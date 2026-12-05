import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { editorOptions, loadMonaco, type editor } from './monaco-loader.ts'
import { hue, originMarkdown } from './source-label.ts'
import { project, type PromptDocumentData } from './prompt-text.ts'
import css from './PromptInspector.module.css'
export type { PromptDocumentData } from './prompt-text.ts'

export type DocumentKey = 'committed' | 'unknown' | 'jump' | 'overview' | 'incomplete' | 'uncertain' | 'noText' | 'editorLoading' | 'editorFailed' | 'retry' | 'promptText'

const tint = (source: string | null): CSSProperties | undefined => source === null ? undefined
  : { '--prompt-source': `hsl(${hue(source)} 65% 55%)` } as CSSProperties

export function PromptDocument({ data, t }: { data: PromptDocumentData; t: (key: DocumentKey) => string }) {
  const id = useId()
  const container = useRef<HTMLDivElement>(null)
  const instance = useRef<editor.IStandaloneCodeEditor | null>(null)
  const rail = useRef<HTMLElement>(null)
  const [selected, select] = useState(0)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    if (data.sections.length === 0) return
    let active = true
    let model: editor.ITextModel | undefined
    let standalone: editor.IStandaloneCodeEditor | undefined
    let scroll: { dispose(): void } | undefined
    setStatus('loading')
    void loadMonaco().then(monaco => {
      if (!active || !container.current) return
      const snapshot = project(data)
      model = monaco.editor.createModel(snapshot.text, 'plaintext')
      standalone = instance.current = monaco.editor.create(container.current, {
        ...editorOptions(), model, ariaLabel: t('promptText'),
      })
      standalone.createDecorationsCollection(snapshot.runs.map(run => ({
        range: new monaco.Range(run.start, 1, run.end, 1),
        options: {
          isWholeLine: true, className: run.source === null ? css.noSource ?? null : `dsh-prompt-tint-${Math.floor(hue(run.source) / 30)}`,
          hoverMessage: { value: originMarkdown(run.source ?? t('unknown')), isTrusted: false },
        },
      })))
      standalone.changeViewZones(accessor => {
        for (const run of snapshot.runs) {
          const heading = document.createElement('div')
          heading.className = css.runTitle ?? ''
          heading.style.setProperty('--prompt-source', run.source ? `hsl(${hue(run.source)} 65% 55%)` : '#888')
          const source = document.createElement('strong')
          const section = document.createElement('small')
          source.textContent = source.title = run.source ?? t('unknown')
          section.textContent = section.title = run.section
          heading.append(source, section)
          accessor.addZone({ afterLineNumber: run.start - 1, heightInPx: 24, domNode: heading, suppressMouseDown: true })
        }
      })
      scroll = standalone.onDidScrollChange(() => {
        const first = standalone?.getVisibleRanges()[0]?.startLineNumber ?? 1
        select(Math.max(0, data.sections.findLastIndex(section => section.line <= first)))
      })
      setStatus('ready')
    }).catch(() => { if (active) setStatus('failed') })
    return () => { active = false; scroll?.dispose(); standalone?.dispose(); model?.dispose(); instance.current = null }
  }, [data.captureId, retry])

  useEffect(() => {
    const track = rail.current
    const marker = track?.querySelector('[aria-current="location"]')
    if (!track || !marker || track.clientHeight === 0) return
    const viewport = track.getBoundingClientRect()
    const bounds = marker.getBoundingClientRect()
    if (bounds.top < viewport.top) track.scrollTop += bounds.top - viewport.top - 3
    else if (bounds.bottom > viewport.bottom) track.scrollTop += bounds.bottom - viewport.bottom + 3
  }, [selected])

  const jump = (index: number, focusEditor = true) => {
    select(index)
    const editor = instance.current
    const line = data.sections[index]?.line
    if (!editor || line === undefined) return
    editor.setPosition({ lineNumber: line, column: 1 })
    editor.revealLineInCenter(line)
    if (focusEditor) editor.focus()
  }
  return <div className={css.reader} data-prompt-document="">
    {data.mode === 'committed' && <p role="status">{t('committed')}</p>}
    {data.incomplete && <p role="status">{t('incomplete')}</p>}
    {data.uncertain && <p role="status">{t('uncertain')}</p>}
    {data.sections.length === 0 ? <p>{t('noText')}</p> : <>
      {status === 'loading' && <p role="status">{t('editorLoading')}</p>}
      {status === 'failed' && <p role="status">{t('editorFailed')} <button type="button" onClick={() => setRetry(n => n + 1)}>{t('retry')}</button></p>}
      <label className={css.jump} htmlFor={id}>{t('jump')}
        <select id={id} value={selected} disabled={status !== 'ready'} onChange={event => jump(Number(event.currentTarget.value))}>
          {data.sections.map((section, i) => <option value={i} key={i}>{section.line} · {section.name}</option>)}
        </select>
      </label>
      <div className={css.editor}>
        <div className={css.monaco} ref={container} />
        <nav className={css.rail} ref={rail} aria-label={t('overview')}>
          {data.sections.map((section, i) => <button key={i} type="button" disabled={status !== 'ready'}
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
