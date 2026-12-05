import { useEffect, useId, useRef, useState } from 'react'
import { Button, IconInspectOutlineRegular, Modal, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import { PromptDocument, type PromptDocumentData } from './PromptDocument.tsx'
import { PromptComparison } from './PromptComparison.tsx'
import css from './PromptInspector.module.css'

export const NS = 'promptInspector'
export const en = {
  title: 'System prompt inspector',
  description: 'Inspect system prompt versions for this conversation. This is not the request sent to the model.',
  close: 'Close',
  retry: 'Retry',
  version: 'Prompt version',
  latest: 'Latest',
  versionNote: 'The inspector keeps up to six distinct versions in memory. Export saves a separate file.',
  updateFailure: 'Could not update the latest version. The version already shown is unchanged.',
  expired: 'This version no longer has a retained export.',
  export: 'Export diff',
  confirm: 'Save on DSH host',
  cancel: 'Cancel',
  exportNote: 'The JSON contains the full prompt and diffs. It is saved to the private directory configured on the DSH host, not downloaded by this browser.',
  latestExport: 'This older host exports the latest capture, which can differ from the summary shown.',
  stale: 'This version is no longer retained on the host.',
  loading: 'Loading…',
  failure: 'The inspector could not complete the request. Try again.',
  empty: 'No assembly captured yet. Run a turn in this conversation.',
  disabled: 'Export is disabled. Configure exportDirectory on the DSH host.',
  notAvailable: 'The inspector is no longer available in this conversation.',
  committed: 'Showing DSH’s latest committed prompt. This host does not supply plugin or hook attribution.',
  sources: 'Prompt sources',
  unknown: 'Unknown or mixed source',
  jump: 'Jump to section',
  overview: 'Prompt overview',
  incomplete: 'This capture is incomplete. Some prompt text may be missing.',
  uncertain: 'This capture does not have reliable line attribution.',
  noText: 'No active prompt text in this capture.',
  editorLoading: 'Loading prompt editor…',
  editorFailed: 'The editor could not load.',
  promptText: 'System prompt text (read only)',
  compare: 'Compare versions',
  single: 'Back to single version',
  older: 'Left / original',
  newer: 'Right / modified',
  olderText: 'Original prompt (read only)',
  newerText: 'Modified prompt (read only)',
  incompleteDiff: 'At least one capture is incomplete. Only the visible text is compared.',
  eolOnly: 'Only line endings differ. Monaco displays the normalized text.',
  sameText: 'The captured text is identical.',
  attributionChanged: 'The captured text is identical, but its recorded section or source metadata differs.',
  localOnly: 'To change the text at the beginning or end, edit prepend and append in the host plugin configuration.',
} as const
export const zh: Record<keyof typeof en, string> = {
  title: '系统提示词检查',
  description: '查看当前会话的系统提示词版本。这不代表模型实际收到的请求内容。',
  close: '关闭',
  retry: '重试',
  version: '提示词版本',
  latest: '最新',
  versionNote: '检查器在内存保留最多六个不同版本，导出时才另存文件。',
  updateFailure: '暂时无法读取最新版本，当前显示的内容没有更改。',
  expired: '该版本已不在主机保留范围内，无法导出。',
  export: '导出差异',
  confirm: '保存到 DSH 主机',
  cancel: '取消',
  exportNote: 'JSON 包含完整提示词和差异，会保存到 DSH 主机配置的私有目录，不会下载到浏览器。',
  latestExport: '旧版宿主会导出最新捕获，可能与当前摘要不一致。',
  stale: '该版本已不在主机保留范围内。',
  loading: '正在读取…',
  failure: '检查器未能完成操作，请重试。',
  empty: '还没有组装记录。请先在当前会话运行一轮。',
  disabled: '导出未开启。请在 DSH 主机配置 exportDirectory。',
  notAvailable: '当前会话已无法使用检查器。',
  committed: '当前显示 DSH 已提交的提示词。此宿主不提供插件或钩子归因。',
  sources: '提示词来源',
  unknown: '来源未确定或混合',
  jump: '跳到段落',
  overview: '提示词导航条',
  incomplete: '这次捕获不完整，部分提示词可能缺失。',
  uncertain: '这次捕获无法可靠标注逐行来源。',
  noText: '这次捕获没有生效的提示词正文。',
  editorLoading: '正在加载提示词编辑器…',
  editorFailed: '编辑器加载失败。',
  promptText: '系统提示词正文（只读）',
  compare: '对比版本',
  single: '返回单版',
  older: '左侧／原版',
  newer: '右侧／修改版',
  olderText: '原版提示词（只读）',
  newerText: '修改版提示词（只读）',
  incompleteDiff: '至少一版捕获不完整，仅对比可见文本。',
  eolOnly: '两版仅换行符不同，编辑器显示统一后的换行。',
  sameText: '两版捕获的正文相同。',
  attributionChanged: '两版捕获的正文相同，但记录的段落或来源不同。',
  localOnly: '如需修改首尾文字，请在宿主插件配置中编辑 prepend 和 append。',
}

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap { promptInspector: keyof typeof en }
}

export type InspectorAction = 'summary' | 'export'
export type InspectorResult =
  | { status: 'ok'; text: string }
  | { status: 'document'; data: PromptDocumentData }
  | { status: 'stale' | 'empty' | 'disabled' | 'notAvailable' | 'failure' }

export interface PromptInspectorFace {
  readonly available: () => Promise<boolean>
  readonly watchAvailability: (refresh: () => void) => () => void
  readonly watchCaptures: (refresh: () => void) => () => void
  readonly inspect: (action: InspectorAction, signal: AbortSignal, captureId?: string) => Promise<InspectorResult>
}

type Props = PropsRuntime<'conversation.session.header.utilities'> & PropsLocale<typeof NS> & InjectFace<PromptInspectorFace>

export function PromptInspector(props: Props) {
  const canList = props.useAccess('commands/list')
  const canRun = props.useAccess('commands/execute')
  const state = props.useSession(session => session.openState)
  if (!canList || !canRun || state !== 'open') return null
  // Do not reuse a dialog, confirmation, or async result across session scopes.
  return <InspectorForSession key={props.sessionId} {...props} />
}

function InspectorForSession({ available, watchAvailability, watchCaptures, inspect, t }: Props) {
  const [visible, setVisible] = useState(false)
  const [open, setOpen] = useState(false)
  const [latest, setLatest] = useState<InspectorResult>()
  const [comparison, setComparison] = useState<{ data: PromptDocumentData; versions: NonNullable<PromptDocumentData['versions']> }>()
  const [old, setOld] = useState<InspectorResult>()
  const [choice, setChoice] = useState('latest')
  const [retry, retryRead] = useState(0)
  const [readError, setReadError] = useState(false)
  const [notice, setNotice] = useState<InspectorResult>()
  const [confirm, setConfirm] = useState<{ id?: string }>()
  const [exporting, setExporting] = useState(false)
  const activeExport = useRef<AbortController | null>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const exportButton = useRef<HTMLButtonElement>(null)
  const noticeId = useId()
  const versionId = useId()

  function clear() {
    activeExport.current?.abort()
    activeExport.current = null
    setOpen(false)
    setConfirm(undefined)
    setLatest(undefined)
    setOld(undefined)
    setChoice('latest')
    setComparison(undefined)
    setNotice(undefined)
    setExporting(false)
    setReadError(false)
  }

  useEffect(() => {
    let revision = 0
    let live = true
    const refresh = (): void => {
      const id = ++revision
      void Promise.resolve().then(available).catch(() => false).then(value => {
        if (!live || id !== revision) return
        setVisible(value)
        if (!value) clear()
      })
    }
    refresh()
    const unwatch = watchAvailability(() => {
      clear()
      setVisible(false)
      refresh()
    })
    return () => { live = false; activeExport.current?.abort(); activeExport.current = null; unwatch() }
  }, [available, watchAvailability])

  useEffect(() => {
    if (!open) return
    let live = true
    let read: AbortController | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let next = false
    const update = () => {
      if (read !== undefined) { next = true; return }
      const token = new AbortController()
      read = token
      void inspect('summary', token.signal).catch((): InspectorResult => ({ status: 'failure' })).then(result => {
        read = undefined
        if (!live) return
        if (result.status === 'failure') {
          setReadError(true)
          setLatest(previous => previous ?? result)
        } else {
          setReadError(false)
          setLatest(result)
        }
        if (next) { next = false; schedule() }
      })
    }
    const schedule = () => {
      clearTimeout(timer)
      timer = setTimeout(update, 90)
    }
    const off = watchCaptures(schedule)
    update()
    return () => { live = false; clearTimeout(timer); read?.abort(); off() }
  }, [open, retry, inspect, watchCaptures])

  useEffect(() => {
    if (!open || choice === 'latest') return
    const token = new AbortController()
    void inspect('summary', token.signal, choice).catch((): InspectorResult => ({ status: 'failure' })).then(result => {
      if (!token.signal.aborted) setOld(result)
    })
    return () => token.abort()
  }, [open, choice, retry, inspect])

  useEffect(() => { if (confirm) cancelButton.current?.focus() }, [confirm])

  function save(captureId?: string): void {
    if (activeExport.current !== null) return
    const token = new AbortController()
    activeExport.current = token
    setConfirm(undefined)
    setExporting(true)
    setNotice(undefined)
    void inspect('export', token.signal, captureId).catch((): InspectorResult => ({ status: 'failure' })).then(result => {
      if (activeExport.current !== token) return
      activeExport.current = null
      setExporting(false)
      setNotice(result)
    })
  }

  if (!visible) return null
  const summary = choice === 'latest' ? latest : old
  const versions = latest?.status === 'document' ? latest.data.versions ?? [] : []
  const expired = choice !== 'latest' && versions.length > 0 && !versions.some(v => v.id === choice)
  return <>
    <Tooltip label={t('title')} side="bottom" delayMs={500}>
      <Button size="sm" type="button" aria-label={t('title')} aria-haspopup="dialog" aria-expanded={open}
        onClick={() => setOpen(true)}>
        <IconInspectOutlineRegular size={16} aria-hidden="true" />
      </Button>
    </Tooltip>
    <Modal open={open} onClose={clear} title={t('title')} description={t('description')} closeLabel={t('close')}
      className={css.dialog ?? ""} contentClassName={css.content ?? ""}>
      <div className={css.body} aria-busy={open && (summary === undefined || exporting)}>
        {versions.length > 0 && <div className={css.versionBar}>
          {!comparison && <><label htmlFor={versionId}>{t('version')}</label>
          <select id={versionId} value={choice} disabled={comparison !== undefined || confirm !== undefined || exporting} onChange={event => {
            setChoice(event.currentTarget.value); setOld(undefined); setNotice(undefined)
          }}>
            <option value="latest">{t('latest')} · #{versions[0]?.sequence}</option>
            {versions.slice(1).map(v => <option key={v.id} value={v.id}>#{v.sequence}</option>)}
            {choice !== 'latest' && !versions.slice(1).some(v => v.id === choice)
              && <option value={choice}>{old?.status === 'document' ? `#${old.data.sequence}` : t('version')}</option>}
          </select></>}
          {comparison ? <Button type="button" size="sm" onClick={() => setComparison(undefined)}>{t('single')}</Button>
            : summary?.status === 'document' && versions.length > 1 && versions.some(v => v.id === summary.data.captureId)
              && <Button type="button" size="sm" disabled={confirm !== undefined || exporting}
                onClick={() => { setNotice(undefined); setComparison({ data: summary.data, versions }) }}>{t('compare')}</Button>}
          <span className={css.hint}>{t('versionNote')}</span>
        </div>}
        {open && summary === undefined && <p role="status">{t('loading')}</p>}
        {comparison ? <PromptComparison initial={comparison.data} versions={comparison.versions} inspect={inspect} t={t} /> : summary && (summary.status === 'document'
          ? <PromptDocument key={summary.data.captureId} data={summary.data} t={t} />
          : summary.status === 'ok' ? <pre className={css.summary}>{summary.text}</pre>
          : <p role="status">{t(summary.status)}</p>)}
        {expired && summary?.status === 'document' && <p role="status">{t('expired')}</p>}
        {readError && latest?.status !== 'failure' && <p role="status">{t('updateFailure')}</p>}
        <p className={css.hint}>{t('localOnly')}</p>
        <div className={css.actions}>
          {(readError || summary?.status === 'failure') && <Button type="button" size="sm"
            onClick={() => retryRead(value => value + 1)}>{t('retry')}</Button>}
          {!comparison && !confirm && <Button ref={exportButton} type="button" size="sm" disabled={exporting || expired || summary?.status !== 'ok' && summary?.status !== 'document'}
            onClick={() => { setNotice(undefined); setConfirm(summary?.status === 'document' ? { id: summary.data.captureId } : {}) }}>{t('export')}</Button>}
        </div>
        {confirm && <div className={css.confirm} role="group" aria-describedby={noticeId}>
          <p id={noticeId}>{t('exportNote')} {!confirm.id && t('latestExport')}</p>
          <div className={css.actions}>
            <Button ref={cancelButton} size="sm" type="button" onClick={() => {
              setConfirm(undefined)
              requestAnimationFrame(() => exportButton.current?.focus())
            }}>{t('cancel')}</Button>
            <Button size="sm" type="button" onClick={() => save(confirm.id)}>{t('confirm')}</Button>
          </div>
        </div>}
        {exporting && <p role="status">{t('loading')}</p>}
        {notice && notice.status !== 'document' && <p role="status">{notice.status === 'ok' ? notice.text : t(notice.status)}</p>}
      </div>
    </Modal>
  </>
}
