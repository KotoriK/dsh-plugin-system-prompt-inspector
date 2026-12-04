import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import css from './PromptInspector.module.css'

export interface PromptDocumentData {
  sequence: number
  captureId: string
  versions?: readonly { id: string; sequence: number }[]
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
  const jump = (index: number, focusSection = true) => {
    select(index)
    const el = sections.current.get(index)
    el?.scrollIntoView({ block: 'start', behavior: 'instant' })
    if (focusSection) el?.focus({ preventScroll: true })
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
            {section.runs.map((run, r) => {
              const Heading = r === 0 ? 'h3' : 'div'
              const source = run.source ?? t('unknown')
              return <div className={css.run} style={tint(run.source)} key={r}>
                <Heading className={css.runTitle} id={r === 0 ? `${id}-section-${i}` : undefined}>
                  {r === 0 && <span className={css.lineNumber}>{section.line}</span>}
                  <span className={css.source} title={source}>{source}</span>
                  <span className={css.sectionName} title={section.name}>{section.name}</span>
                </Heading>
                <pre>{run.text}</pre>
              </div>
            })}
          </section>)}
        </div>
        <nav className={css.rail} ref={rail} aria-label={t('overview')}>
          {data.sections.map((section, i) => <button key={i} type="button"
            title={`${section.name} · ${[...new Set(section.runs.map(run => run.source ?? t('unknown')))].join(', ')}`}
            aria-label={`${section.line} · ${section.name}`}
            aria-current={i === selected ? 'location' : undefined}
            tabIndex={i === selected ? 0 : -1}
            onClick={() => jump(i)}
            onKeyDown={event => {
              const last = data.sections.length - 1
              const next = event.key === 'ArrowDown' ? Math.min(i + 1, last)
                : event.key === 'ArrowUp' ? Math.max(i - 1, 0)
                : event.key === 'Home' ? 0 : event.key === 'End' ? last : undefined
              if (next === undefined) return
              event.preventDefault()
              jump(next, false)
              rail.current?.querySelectorAll('button')[next]?.focus({ preventScroll: true })
            }}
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
