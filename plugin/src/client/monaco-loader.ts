import type { editor } from 'monaco-editor'
import { EDITOR_PATH } from '../editor-path.ts'
export type Monaco = Pick<typeof import('monaco-editor'), 'editor' | 'Range'>
export type { editor }

let loading: Promise<Monaco> | undefined
let attempt = 0
let workerConfigured = false
export function loadMonaco(): Promise<Monaco> {
  if (loading) return loading
  // Resolve against the host's base URL, as with the version-read endpoint.
  const base = new URL(EDITOR_PATH.slice(1), document.baseURI)
  if (!workerConfigured) {
    globalThis.MonacoEnvironment ??= {}
    const other = globalThis.MonacoEnvironment.getWorker
    globalThis.MonacoEnvironment.getWorker = (id, label) =>
      label === 'editorWorkerService' || !other
        ? new Worker(new URL('worker.js', base), { type: 'module', name: 'prompt-inspector-monaco' })
        : other(id, label)
    workerConfigured = true
  }
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = new URL('editor.css', base).href
  const styled = new Promise<void>((resolve, reject) => {
    link.onload = () => resolve()
    link.onerror = () => reject(new Error('Editor stylesheet unavailable'))
  })
  document.head.append(link)
  const url = new URL('editor.js', base)
  if (attempt > 0) url.searchParams.set('retry', String(attempt))
  loading = Promise.all([styled, import(url.href) as Promise<Monaco>]).then(([, monaco]) => monaco)
    .catch(error => { link.remove(); attempt++; loading = undefined; throw error })
  return loading
}

export function editorOptions() {
  const dark = getComputedStyle(document.documentElement).colorScheme.includes('dark')
  return {
    theme: dark ? 'vs-dark' : 'vs',
    readOnly: true, domReadOnly: true, automaticLayout: true,
    wordWrap: 'on', minimap: { enabled: false }, guides: { indentation: false },
    scrollBeyondLastLine: false, folding: false, renderLineHighlight: 'none',
    fontSize: 13, lineHeight: 20, stickyScroll: { enabled: false },
    accessibilitySupport: 'auto', scrollbar: { alwaysConsumeMouseWheel: false },
  } as const
}
