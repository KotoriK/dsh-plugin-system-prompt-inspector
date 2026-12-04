import { randomUUID } from 'node:crypto'
import { stat, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-commands'
import type {} from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-client-connection'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { PROMPT_DOCUMENT_PATH, promptDocument, promptDocumentResponse } from './document.ts'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { committedPrompt } from './committed.ts'
import type { ObserveAssembly, PromptTraceReport } from './trace-types.ts'
import Schema from '@deepseek-ai/schemastery'
import { createReport, summarize } from './report.ts'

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
  const documents = new WeakMap<PromptTraceReport, ReturnType<typeof promptDocument> & { captureId: string }>()
  const latest = new WeakMap<object, WeakMap<object, PromptTraceReport>>()
  const committedCache = new WeakMap<object, { revision: string; report: PromptTraceReport | undefined }>()
  const observe: unknown = Reflect.get(ctx.systemPrompt, 'observeAssembly')
  const current = (agent: Agent): PromptTraceReport | undefined => {
    const live = latest.get(agent.session)?.get(agent)
    if (live !== undefined) return live
    const revision = String(agent.session.surface.contentGeneration) + ':' + agent.session.surface.systemNodes.map(node => node.seq).join(',')
    const previous = committedCache.get(agent.session)
    if (previous?.revision === revision) return previous.report
    const report = committedPrompt(agent.session)
    committedCache.set(agent.session, { revision, report })
    return report
  }
  if (typeof observe === 'function') ctx.effect(() => (observe as ObserveAssembly).call(ctx.systemPrompt, ({ session, scope }, report) => {
    if (session === undefined || scope === undefined) return
    const scopes = latest.get(session) ?? new WeakMap<object, PromptTraceReport>()
    latest.set(session, scopes)
    if ((scopes.get(scope)?.sequence ?? 0) < report.sequence) scopes.set(scope, report)
  }), 'prompt-inspector: observe')

  // Match the built-in Session Markdown route: exact Connection routes are
  // authenticated and explicitly owner-only in the pinned Connection carrier.
  // Optional injection leaves non-Web profiles and the slash command usable.
  ctx.inject(['connection', 'agents'], (web) => {
    web.effect(() => web.connection.fetch.register({
      path: PROMPT_DOCUMENT_PATH,
      methods: ['GET'],
      requestBody: 'buffered',
      async fetch(request) {
        const id = new URL(request.url).searchParams.get('sessionId')
        if (id === null || !/^[a-zA-Z0-9_.:-]{1,256}$/u.test(id)) return promptDocumentResponse(undefined, 400)
        const agent = web.agents.get(id as SessionId)
        if (agent === undefined || (agent.session.header.delegationDepth ?? 0) !== 0) {
          return promptDocumentResponse(undefined, 404)
        }
        const report = current(agent)
        if (report === undefined) return promptDocumentResponse(undefined, 204)
        let document = documents.get(report)
        if (document === undefined) {
          document = { ...promptDocument(report), captureId: randomUUID() }
          documents.set(report, document)
        }
        return promptDocumentResponse(document)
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
      const report = current(agent)
      if (captureId !== undefined && (report === undefined || documents.get(report)?.captureId !== captureId)) {
        return { kind: 'error', text: 'The displayed prompt capture changed. Refresh the prompt before exporting.' }
      }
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
