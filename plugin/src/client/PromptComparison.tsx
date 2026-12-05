import { useEffect, useId, useRef, useState } from 'react'
import { editorOptions, loadMonaco, type editor } from './monaco-loader.ts'
import { hue, originMarkdown } from './source-label.ts'
import { project, type PromptDocumentData } from './prompt-text.ts'
import type { InspectorResult, PromptInspectorFace } from './PromptInspector.tsx'
import css from './PromptInspector.module.css'

type Version = { id: string; sequence: number }
export type ComparisonKey = 'older' | 'newer' | 'loading' | 'stale' | 'failure' | 'editorLoading' | 'editorFailed' | 'retry' | 'incompleteDiff' | 'sameText' | 'attributionChanged' | 'olderText' | 'newerText' | 'unknown' | 'eolOnly'

export function PromptComparison({ initial, versions, inspect, t }: {
  initial: PromptDocumentData
  versions: readonly Version[]
  inspect: PromptInspectorFace['inspect']
  t: (key: ComparisonKey) => string
}) {
  // The list and loaded snapshots are pinned for this comparison, not replaced by live updates.
  const [available] = useState(() => versions.slice())
  const [ids, select] = useState(() => {
    const index = versions.findIndex(v => v.id === initial.captureId)
    return index >= 0 && index < versions.length - 1
      ? [versions[index + 1]!.id, initial.captureId]
      : [initial.captureId, versions[Math.max(0, index - 1)]!.id]
  })
  const cache = useRef(new Map([[initial.captureId, initial]]))
  const [result, setResult] = useState<{ data: [PromptDocumentData, PromptDocumentData] } | { error: 'stale' | 'failure' }>()
  const [retry, retryRead] = useState(0)
  const id = useId()
  useEffect(() => {
    const abort = new AbortController()
    setResult(undefined)
    const fetchSide = async (captureId: string): Promise<InspectorResult> => {
      const data = cache.current.get(captureId)
      if (data) return { status: 'document', data }
      const response = await inspect('summary', abort.signal, captureId)
      if (response.status === 'document' && response.data.captureId === captureId && !abort.signal.aborted) cache.current.set(captureId, response.data)
      return response.status === 'document' && response.data.captureId !== captureId ? { status: 'failure' } : response
    }
    const [a, b] = ids as [string, string]
    void Promise.all([fetchSide(a), fetchSide(b)]).then(([left, right]) => {
      if (abort.signal.aborted) return
      if (left.status === 'document' && right.status === 'document') setResult({ data: [left.data, right.data] })
      else setResult({ error: left.status === 'stale' || right.status === 'stale' ? 'stale' : 'failure' })
    }).catch(() => { if (!abort.signal.aborted) setResult({ error: 'failure' }) })
    return () => abort.abort()
  }, [ids, retry, inspect])
  return <section className={css.reader} data-prompt-comparison="">
    <div className={css.versionBar}>
      {(['older', 'newer'] as const).map((side, index) => <label htmlFor={id + side} key={side}>{t(side)}{' '}
        <select id={id + side} value={ids[index]} onChange={event => {
          const value = event.currentTarget.value
          select(previous => previous.map((old, i) => index === i ? value : old))
        }}>
          {available.map(version => <option key={version.id} value={version.id} disabled={version.id === ids[1 - index]}>#{version.sequence}</option>)}
        </select>
      </label>)}
    </div>
    {!result ? <p role="status">{t('loading')}</p>
      : 'error' in result ? <p role="status">{t(result.error)} <button type="button" onClick={() => retryRead(n => n + 1)}>{t('retry')}</button></p>
      : <Diff key={result.data.map(data => data.captureId).join(':')} pair={result.data} t={t} />}
  </section>
}

function Diff({ pair, t }: { pair: [PromptDocumentData, PromptDocumentData]; t: (key: ComparisonKey) => string }) {
  const container = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [attempt, retry] = useState(0)
  const original = project(pair[0])
  const modified = project(pair[1])
  const incomplete = pair.some(side => side.incomplete)
  const equal = original.text === modified.text
  const equalAfterEol = original.text.replace(/\r\n?/g, '\n') === modified.text.replace(/\r\n?/g, '\n')
  const changedOrigins = JSON.stringify(original.runs) !== JSON.stringify(modified.runs)
  useEffect(() => {
    let live = true
    let diff: editor.IStandaloneDiffEditor | undefined
    let a: editor.ITextModel | undefined
    let b: editor.ITextModel | undefined
    setStatus('loading')
    void loadMonaco().then(monaco => {
      if (!live || !container.current) return
      diff = monaco.editor.createDiffEditor(container.current, {
        ...editorOptions(), originalEditable: false, renderSideBySide: true, useInlineViewWhenSpaceIsLimited: true,
        renderSideBySideInlineBreakpoint: 680, diffWordWrap: 'on', ignoreTrimWhitespace: false,
        hideUnchangedRegions: { enabled: true, contextLineCount: 3, minimumLineCount: 6, revealLineCount: 10 },
        renderMarginRevertIcon: false, renderGutterMenu: false,
        originalAriaLabel: t('olderText'), modifiedAriaLabel: t('newerText'),
      })
      a = monaco.editor.createModel(original.text, 'plaintext')
      b = monaco.editor.createModel(modified.text, 'plaintext')
      diff.setModel({ original: a, modified: b })
      for (const [side, snapshot] of [[diff.getOriginalEditor(), original], [diff.getModifiedEditor(), modified]] as const) {
        side.createDecorationsCollection(snapshot.runs.map(run => ({
          range: new monaco.Range(run.start, 1, run.end, 1),
          options: {
            isWholeLine: true,
            linesDecorationsClassName: `dsh-prompt-origin-${run.source === null ? 'unknown' : Math.floor(hue(run.source) / 30)}`,
            hoverMessage: { value: originMarkdown(`${run.source ?? t('unknown')} · ${run.section}`), isTrusted: false },
          },
        })))
      }
      setStatus('ready')
    }).catch(() => { if (live) setStatus('failed') })
    return () => { live = false; diff?.dispose(); a?.dispose(); b?.dispose() }
  }, [attempt])
  return <>
    {incomplete && <p role="status">{t('incompleteDiff')}</p>}
    {!incomplete && equal && <p role="status">{t(changedOrigins ? 'attributionChanged' : 'sameText')}</p>}
    {!incomplete && !equal && equalAfterEol && <p role="status">{t('eolOnly')}</p>}
    {status === 'loading' && <p role="status">{t('editorLoading')}</p>}
    {status === 'failed' && <p role="status">{t('editorFailed')} <button type="button" onClick={() => retry(n => n + 1)}>{t('retry')}</button></p>}
    <div ref={container} className={css.diff} />
  </>
}
