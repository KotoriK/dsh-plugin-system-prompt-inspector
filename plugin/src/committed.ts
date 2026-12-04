import type { Session } from '@deepseek-ai/dsh-session'
import type { PromptTraceReport } from './trace-types.ts'

/** Base host compatibility: read surviving native system nodes of the exact live Session only. */
export function committedPrompt(session: Session): PromptTraceReport | undefined {
  const nodes = session.surface.systemNodes
  if (nodes.length === 0) return undefined
  let known = true
  let complete = false
  let sequence = 0
  const sections = new Map<string, { name: string; order: number; text: string }>()
  const surface: string[] = []
  let budget = 1_000_000
  let truncated = false
  for (const { seq } of nodes) {
    sequence = Math.max(sequence, seq)
    // This pinned compatibility reader is limited to the proven native system-node ids;
    // it does not read chat, unrelated events, or a dormant Session from disk.
    const event = session.eventAt(seq)
    if (event?.type !== 'system/message') continue
    const { source, content } = event.data.message
    for (const block of content) {
      if (block.type !== 'text' || block.text.trim() === '') continue
      if (budget <= 0) { truncated = true; break }
      const text = block.text.trim()
      surface.push(text.slice(0, budget))
      if (text.length > budget) truncated = true
      budget -= text.length
    }
    if (source.sections === undefined) {
      if (content.some(b => b.type === 'text' && b.text.trim() !== '')) known = false
      continue
    }
    if (source.reset) {
      known = true
      sections.clear()
    }
    if (!known) continue
    complete = source.complete === true
    for (const row of source.sections) {
      if (row.state === 'retired') sections.delete(row.name)
      else {
        const block = content[row.contentIndex]
        if (block?.type !== 'text') { known = false; break }
        sections.set(row.name, { name: row.name, order: row.order, text: block.text.trim() })
      }
    }
  }
  const list = known && !truncated ? [...sections.values()].sort((a,b) => a.order - b.order || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    : [{ name: 'Recorded system text (section metadata unavailable)', order: 0, text: surface.join('\n\n') }]
  return { mode: 'committed', sequence, registered: [], steps: [], variables: [], complete, truncated,
    final: list.map(section => ({ section, rendered: section.text })) }
}
