import { useEffect, useId, useRef, useState } from 'react'
import { Button, IconInspectOutlineRegular, Modal, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import { PromptDocument, type PromptDocumentData } from './PromptDocument.tsx'
import css from './PromptInspector.module.css'

export const NS = 'promptInspector'
export const en = {
  title: 'System prompt inspector',
  description: 'See who contributed to the latest assembly for this conversation. This is not the request sent to the model.',
  close: 'Close',
  refresh: 'Refresh prompt',
  export: 'Export diff',
  confirm: 'Save on DSH host',
  cancel: 'Cancel',
  exportNote: 'The JSON contains the full prompt and diffs. It is saved to the private directory configured on the DSH host, not downloaded by this browser.',
  latestExport: 'This older host exports the latest capture, which can differ from the summary shown.',
  stale: 'The prompt changed. Refresh the prompt before exporting.',
  loading: 'Loading…',
  failure: 'The inspector could not complete the request. Try again.',
  empty: 'No assembly captured yet. Run a turn in this conversation, then refresh.',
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
  localOnly: 'To change the text at the beginning or end, edit prepend and append in the host plugin configuration.',
} as const
export const zh: Record<keyof typeof en, string> = {
  title: '系统提示词检查',
  description: '查看当前会话最近一次组装的段落来源。这不代表模型实际收到的请求内容。',
  close: '关闭',
  refresh: '刷新提示词',
  export: '导出差异',
  confirm: '保存到 DSH 主机',
  cancel: '取消',
  exportNote: 'JSON 包含完整提示词和差异，会保存到 DSH 主机配置的私有目录，不会下载到浏览器。',
  latestExport: '旧版宿主会导出最新捕获，可能与当前摘要不一致。',
  stale: '提示词捕获已更新，请先刷新正文再导出。',
  loading: '正在读取…',
  failure: '检查器未能完成操作，请重试。',
  empty: '还没有组装记录。请先在当前会话运行一轮，再刷新。',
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

function InspectorForSession({ available, watchAvailability, inspect, t }: Props) {
  const [visible, setVisible] = useState(false)
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [summary, setSummary] = useState<InspectorResult>()
  const [notice, setNotice] = useState<InspectorResult>()
  const [pending, setPending] = useState<InspectorAction>()
  const active = useRef<AbortController | null>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const exportButton = useRef<HTMLButtonElement>(null)
  const noticeId = useId()

  function clear() {
    active.current?.abort()
    active.current = null
    setOpen(false)
    setConfirm(false)
    setSummary(undefined)
    setNotice(undefined)
    setPending(undefined)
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
    return () => { live = false; active.current?.abort(); active.current = null; unwatch() }
  }, [available, watchAvailability])

  useEffect(() => { if (confirm) cancelButton.current?.focus() }, [confirm])

  function run(action: InspectorAction): void {
    if (active.current !== null) return
    const token = new AbortController()
    active.current = token
    setConfirm(false)
    setPending(action)
    setNotice(undefined)
    const captureId = action === 'export' && summary?.status === 'document' ? summary.data.captureId : undefined
    void Promise.resolve().then(() => active.current === token ? inspect(action, token.signal, captureId) : undefined)
      .catch((): InspectorResult => ({ status: 'failure' })).then(result => {
      if (result === undefined || active.current !== token) return
      active.current = null
      setPending(undefined)
      if (action === 'summary') setSummary(result)
      else setNotice(result)
    })
  }

  if (!visible) return null
  return <>
    <Tooltip label={t('title')} side="bottom" delayMs={500}>
      <Button size="sm" type="button" aria-label={t('title')} aria-haspopup="dialog" aria-expanded={open}
        onClick={() => { setOpen(true); run('summary') }}>
        <IconInspectOutlineRegular size={16} aria-hidden="true" />
      </Button>
    </Tooltip>
    <Modal open={open} onClose={clear} title={t('title')} description={t('description')} closeLabel={t('close')}
      className={css.dialog ?? ""} contentClassName={css.content ?? ""}>
      <div className={css.body} aria-busy={pending !== undefined}>
        {pending === 'summary' && <p role="status">{t('loading')}</p>}
        {pending !== 'summary' && summary && (summary.status === 'document'
          ? <PromptDocument key={summary.data.captureId} data={summary.data} t={t} />
          : summary.status === 'ok' ? <pre className={css.summary}>{summary.text}</pre>
          : <p role="status">{t(summary.status)}</p>)}
        <p className={css.hint}>{t('localOnly')}</p>
        <div className={css.actions}>
          <Button type="button" size="sm" disabled={pending !== undefined || confirm} onClick={() => run('summary')}>{t('refresh')}</Button>
          {!confirm && <Button ref={exportButton} type="button" size="sm" disabled={pending !== undefined || notice?.status === 'stale' || summary?.status !== 'ok' && summary?.status !== 'document'}
            onClick={() => { setNotice(undefined); setConfirm(true) }}>{t('export')}</Button>}
        </div>
        {confirm && <div className={css.confirm} role="group" aria-describedby={noticeId}>
          <p id={noticeId}>{t('exportNote')} {summary?.status === 'ok' && t('latestExport')}</p>
          <div className={css.actions}>
            <Button ref={cancelButton} size="sm" type="button" onClick={() => {
              setConfirm(false)
              requestAnimationFrame(() => exportButton.current?.focus())
            }}>{t('cancel')}</Button>
            <Button size="sm" type="button" onClick={() => run('export')}>{t('confirm')}</Button>
          </div>
        </div>}
        {pending === 'export' && <p role="status">{t('loading')}</p>}
        {notice && notice.status !== 'document' && <p role="status">{notice.status === 'ok' ? notice.text : t(notice.status)}</p>}
      </div>
    </Modal>
  </>
}
