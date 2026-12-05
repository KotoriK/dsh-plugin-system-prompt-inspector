import { randomUUID } from 'node:crypto'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-commands'
import type {} from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-client-connection'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { PROMPT_DOCUMENT_PATH, promptDocument, promptDocumentResponse } from './document.ts'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { committedPrompt } from './committed.ts'
import type { ObserveAssembly } from './trace-types.ts'
import Schema from '@deepseek-ai/schemastery'
import { createReport, summarize } from './report.ts'
import { remember, type Capture } from './versions.ts'
import { EDITOR_PATH } from './editor-path.ts'

export const name = 'prompt-inspector'
export const inject = ['commands', 'systemPrompt']

export interface Config {
  prepend: string
  append: string
  exportDirectory: string
}

export const Config: Schema<Config> = Schema.object({
  prepend: Schema.string().max(32_768).default(''),
  append: Schema.string().max(32_768).default(''),
  exportDirectory: Schema.string().default(''),
})

export function apply(ctx: Context, config: Config): void {
  const directory = config.exportDirectory || undefined
  if (directory !== undefined && !isAbsolute(directory)) throw new Error('prompt-inspector exportDirectory must be absolute')
  const documents = new WeakMap<Capture, ReturnType<typeof promptDocument>>()
  const history = new WeakMap<object, readonly Capture[]>()
  const lastSequence = new WeakMap<object, number>()
  const committedRevision = new WeakMap<object, string>()
  const observe: unknown = Reflect.get(ctx.systemPrompt, 'observeAssembly')
  const captures = (agent: Agent): readonly Capture[] => {
    const previous = history.get(agent) ?? []
    if (previous[0]?.report.mode !== 'committed' && previous.length > 0) return previous
    const revision = String(agent.session.surface.contentGeneration) + ':' + agent.session.surface.systemNodes.map(node => node.seq).join(',')
    if (committedRevision.get(agent) === revision) return previous
    const report = committedPrompt(agent.session)
    if (report === undefined) return previous
    committedRevision.set(agent, revision)
    const next = remember(previous, report)
    history.set(agent, next)
    return next
  }
  if (typeof observe === 'function') ctx.effect(() => (observe as ObserveAssembly).call(ctx.systemPrompt, ({ session, scope }, report) => {
    if (session === undefined || scope === undefined || Reflect.get(scope, 'session') !== session || report.sequence <= (lastSequence.get(scope) ?? -1)) return
    lastSequence.set(scope, report.sequence)
    const previous = history.get(scope) ?? []
    history.set(scope, remember(previous[0]?.report.mode === 'committed' ? [] : previous, report))
  }), 'prompt-inspector: observe')

  // Match the built-in Session Markdown route: exact Connection routes are
  // authenticated and explicitly owner-only in the pinned Connection carrier.
  // Optional injection leaves non-Web profiles and the slash command usable.
  ctx.inject(['connection', 'agents'], (web) => {
    for (const [file, type] of Object.entries({
      'editor.js': 'text/javascript; charset=utf-8',
      'worker.js': 'text/javascript; charset=utf-8',
      'editor.css': 'text/css; charset=utf-8',
      'codicon.ttf': 'font/ttf',
    })) {
      const url = new URL('./monaco/' + file, import.meta.url)
      web.effect(() => web.connection.fetch.register({
        path: EDITOR_PATH + file,
        methods: ['GET'],
        requestBody: 'buffered',
        async fetch() {
          const bytes = await readFile(url).catch(() => undefined)
          const headers = { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-cache' }
          return new Response(bytes ? new Uint8Array(bytes) : null, { status: bytes ? 200 : 404, headers })
        },
      }), 'prompt-inspector editor asset: ' + file)
    }
    web.effect(() => web.connection.fetch.register({
      path: PROMPT_DOCUMENT_PATH,
      methods: ['GET'],
      requestBody: 'buffered',
      async fetch(request) {
        const query = new URL(request.url).searchParams
        const id = query.get('sessionId')
        const captureId = query.get('captureId')
        if (id === null || !/^[a-zA-Z0-9_.:-]{1,256}$/u.test(id)
          || (captureId !== null && !/^[a-f0-9-]{36}$/u.test(captureId))) return promptDocumentResponse(undefined, 400)
        const agent = web.agents.get(id as SessionId)
        if (agent === undefined || (agent.session.header.delegationDepth ?? 0) !== 0) return promptDocumentResponse(undefined, 404)
        const list = captures(agent)
        const capture = captureId === null ? list[0] : list.find(item => item.id === captureId)
        if (capture === undefined) return promptDocumentResponse(undefined, captureId === null ? 204 : 410)
        let document = documents.get(capture)
        if (document === undefined) {
          document = promptDocument(capture.report)
          documents.set(capture, document)
        }
        return promptDocumentResponse({ ...document,
          captureId: capture.id,
          versions: list.map(item => ({ id: item.id, sequence: item.report.sequence })),
        })
      },
    }), 'prompt-inspector: owner web document')
  })

  const placements = [
    { name: 'prompt-inspector:prepend', order: -Number.MAX_VALUE, text: config.prepend },
    { name: 'prompt-inspector:append', order: Number.MAX_VALUE, text: config.append },
  ]
  for (const section of placements) {
    if (section.text.trim() !== '') ctx.systemPrompt.section({ ...section, interpolate: false })
  }

  ctx.effect(() => ctx.commands.register({
    name: 'prompt-inspect',
    description: 'Inspect the latest assembled system prompt for this session',
    input: { hint: 'Optional: export (write a private local report)' },
    recordInput: false,
    async handler({ agent, rawInput, signal }) {
      const action = rawInput.trim()
      const captureId = /^export ([a-f0-9-]{36})$/u.exec(action)?.[1]
      if (action !== '' && action !== 'export' && captureId === undefined) {
        return { kind: 'error', text: 'Usage: /prompt-inspect [export]' }
      }
      const list = captures(agent)
      const selected = captureId === undefined ? list[0] : list.find(item => item.id === captureId)
      if (captureId !== undefined && selected === undefined) {
        return { kind: 'error', text: 'The selected prompt capture is no longer retained.' }
      }
      const report = selected?.report
      if (report === undefined) return { kind: 'error', text: 'No captured assembly yet. Run a turn in this session first.' }
      if (action === '') return { kind: 'success', text: report.mode === 'committed'
        ? ['Latest committed prompt in DSH (plugin and hook attribution unavailable on this host).', ...report.final.map(({ section }) => `• ${section.name}`)].join('\n').slice(0, 12_000)
        : summarize(report) }
      if (directory === undefined) return { kind: 'error', text: 'Local export is disabled. Configure exportDirectory in the plugin overlay.' }
      const info = await stat(directory).catch(() => undefined)
      if (!info?.isDirectory() || (process.platform !== 'win32' && (info.mode & 0o077) !== 0)) {
        return { kind: 'error', text: 'The export directory must already exist and be private (0700 on Unix).' }
      }
      signal.throwIfAborted()
      const filename = `prompt-inspection-${randomUUID()}.json`
      try {
        await writeFile(join(directory, filename), JSON.stringify(report.mode === 'committed' ? report : createReport(report), null, 2) + '\n', { mode: 0o600, flag: 'wx' })
      } catch {
        return { kind: 'error', text: 'Unable to save the local prompt report. Check the host export configuration.' }
      }
      return { kind: 'success', text: `Local report saved: ${filename}. It may contain private prompt content.` }
    },
  }), 'prompt-inspector: command')
}
