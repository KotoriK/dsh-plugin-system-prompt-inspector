import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type { PromptDocumentData } from './PromptDocument.tsx'
import { en, zh, NS, PromptInspector, type InspectorResult, type PromptInspectorFace } from './PromptInspector.tsx'

const COMMAND = 'prompt-inspect'

/** Optional header contribution; raw prompt bypasses command-result logging. */
export function mountPromptInspector(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'prompt-inspector: dictionaries')
  ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
    name: 'conversation.session.header.utilities',
    id: COMMAND,
    order: 35,
    locale: NS,
    inject: (sessionId): PromptInspectorFace => ({
      available: async () => {
        if (ctx.sessions.subagentAddress(sessionId) !== undefined) return false
        if (ctx.sessions.binding(sessionId) === undefined) return false
        const result = await ctx.remote.commands.list(sessionId)
        return result.ok && result.value.some(entry => entry.name === COMMAND
          && entry.description === 'Inspect the latest assembled system prompt for this session')
      },
      watchAvailability: (refresh) => {
        const offCommands = ctx.remote.$on('commands/change', refresh)
        const offPreset = ctx.remote.$on('agent-preset/selected', changed => {
          if (changed === sessionId) refresh()
        })
        const offReset = ctx.on('connection/reset', refresh)
        return () => { offCommands(); offPreset(); offReset() }
      },
      watchCaptures: (refresh) => {
        const events = ctx.sessions.binding(sessionId)?.eventSource
        return events?.subscribe(() => {
          const { change } = events.getSnapshot()
          if (change.kind === 'replace' || (change.kind === 'append' && change.entries.some(({ event, type }) =>
            type === 'event' && (event.type === 'system/message' || event.type === 'step/end' || event.type === 'turn/end')))) refresh()
        }) ?? (() => {})
      },
      inspect: async (action, signal, captureId): Promise<InspectorResult> => {
        if (action === 'summary') {
          const query = new URLSearchParams({ sessionId })
          if (captureId !== undefined) query.set('captureId', captureId)
          const response = await fetch(`api/prompt-inspector.document?${query}`, {
            signal, cache: 'no-store', credentials: 'same-origin', redirect: 'error',
          })
          if (response.status === 204) return { status: 'empty' }
          if (response.status === 410) return { status: 'stale' }
          if (response.status === 403) return { status: 'notAvailable' }
          if (response.ok && response.headers.get('content-type')?.startsWith('application/json')) {
            const data = await response.json() as PromptDocumentData
            if (!/^[a-f0-9-]{36}$/u.test(data.captureId)) return { status: 'failure' }
            return { status: 'document', data }
          }
          // An older inspector host can still provide the prior metadata-only summary.
          if (response.status !== 404 || captureId !== undefined) return { status: 'failure' }
          signal.throwIfAborted()
        }
        const result = await ctx.remote.commands.execute(sessionId, action === 'export'
          ? captureId === undefined ? '/prompt-inspect export' : `/prompt-inspect export ${captureId}`
          : '/prompt-inspect', [])
        if (!result.ok) return { status: 'failure' }
        if (result.value === undefined) return { status: 'notAvailable' }
        const reply = result.value.result
        if (reply.kind === 'success' && typeof reply.text === 'string') return { status: 'ok', text: reply.text }
        if (reply.text === 'No captured assembly yet. Run a turn in this session first.') return { status: 'empty' }
        if (reply.text === 'The selected prompt capture is no longer retained.' || reply.text === 'The displayed prompt capture changed. Refresh the prompt before exporting.') return { status: 'stale' }
        if (reply.text === 'Local export is disabled. Configure exportDirectory in the plugin overlay.') return { status: 'disabled' }
        return { status: 'failure' }
      },
    }),
  }, PromptInspector))
}
