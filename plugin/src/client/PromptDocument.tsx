import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import css from './PromptInspector.module.css'

export interface PromptDocumentData {
  sequence: number
  captureId: string
  mode?: 'committed' | 'assembly'
  incomplete: boolean
  uncertain: boolean
  sections: { name: string; line: number; runs: { source: string | null; text: string }[] }[]
}

export type DocumentKey = 'committed' | 'sources' | 'unknown' | 'jump' | 'overview' | 'incomplete' | 'uncertain' | 'noText'

const hue = (value: string): number => {
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619)
  return (hash >>> 0) % 360
}

function tint(source: string | null): CSSProperties | undefined {
  // Labels remain primary; colors supplement them. Neutral hatching is not a source.
  return source === null ? undefined : { '--prompt-source': `hsl(${hue(source)} 65% 55%)` } as CSSProperties
}

export function PromptDocument({ data, t }: { data: PromptDocumentData; t: (key: DocumentKey) => string }) {
  const id = useId()
  const sections = useRef(new Map<number, HTMLElement>())
  const rail = useRef<HTMLElement>(null)
  const [selected, select] = useState(0)
  useEffect(() => {
    const track = rail.current
    const marker = track?.querySelector('[aria-current="location"]')
    if (!track || !marker || track.clientHeight === 0) return
    const viewport = track.getBoundingClientRect()
    const bounds = marker.getBoundingClientRect()
    if (bounds.top < viewport.top) track.scrollTop += bounds.top - viewport.top - 3
    else if (bounds.bottom > viewport.bottom) track.scrollTop += bounds.bottom - viewport.bottom + 3
  }, [selected])
  const sources = new Set(data.sections.flatMap(section => section.runs.map(run => run.source)))
  const jump = (index: number) => {
    select(index)
    const el = sections.current.get(index)
    el?.scrollIntoView({ block: 'start', behavior: 'instant' })
    el?.focus({ preventScroll: true })
  }
  return <div className={css.reader} data-prompt-document="">
    {data.mode === 'committed' && <p role="status">{t('committed')}</p>}
    {data.incomplete && <p role="status">{t('incomplete')}</p>}
    {data.uncertain && <p role="status">{t('uncertain')}</p>}
    {data.sections.length === 0 ? <p>{t('noText')}</p> : <>
      <label className={css.jump} htmlFor={id}>{t('jump')}
        <select id={id} value={selected} onChange={event => jump(Number(event.currentTarget.value))}>
          {data.sections.map((section, i) => <option value={i} key={i}>{section.line} · {section.name}</option>)}
        </select>
      </label>
      <ul className={css.legend} aria-label={t('sources')}>
        {[...sources].map((source, i) => <li key={i}><i aria-hidden="true" className={css.swatch} style={tint(source)} />{source ?? t('unknown')}</li>)}
      </ul>
      <div className={css.editor}>
        <div className={css.scroll} onScroll={event => {
          const top = event.currentTarget.getBoundingClientRect().top
          for (const [index, section] of sections.current) {
            if (section.getBoundingClientRect().bottom > top + 10) { select(index); break }
          }
        }}>
          {data.sections.map((section, i) => <section className={css.section} key={i} tabIndex={-1}
            aria-labelledby={`${id}-section-${i}`} ref={el => {
              if (el === null) sections.current.delete(i)
              else sections.current.set(i, el)
            }}>
            <h3 id={`${id}-section-${i}`}><span>{section.line}</span>{section.name}</h3>
            {section.runs.map((run, r) => <div className={css.run} style={tint(run.source)} key={r}>
              <div className={css.source}>{run.source ?? t('unknown')}</div>
              <pre>{run.text}</pre>
            </div>)}
          </section>)}
        </div>
        <nav className={css.rail} ref={rail} aria-label={t('overview')}>
          {data.sections.map((section, i) => <button key={i} type="button"
            title={section.name} aria-label={`${section.line} · ${section.name}`}
            aria-current={i === selected ? 'location' : undefined}
            onClick={() => jump(i)}
            style={{ flexGrow: Math.max(1, Math.min(80, (data.sections[i + 1]?.line ?? section.line + 5) - section.line)) }}>
            {section.runs.map((run, r) => <i key={r} aria-hidden="true" style={{
              ...tint(run.source), flexGrow: Math.max(1, (run.text.match(/\n/g)?.length ?? 0) + 1),
            }} />)}
          </button>)}
        </nav>
      </div>
    </>}
  </div>
}
