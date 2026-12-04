import type { PromptTraceReport } from './trace-types.ts'
import { createReport, splitLines } from './report.ts'

export const PROMPT_DOCUMENT_PATH = '/api/prompt-inspector.document'

/** Bound browser payload and number of rendered spans. Never imply a clipped capture is complete. */
const MAX_TEXT = 262_144
const MAX_LINES = 8_192
const MAX_SECTIONS = 256

export function promptDocument(trace: PromptTraceReport) {
  let budget = 12_000_000
  for (const { sections } of trace.steps) {
    for (const { after, before } of sections) {
      const left = before?.text.match(/\n/g)?.length ?? 0
      const right = after?.text.match(/\n/g)?.length ?? 0
      budget -= Math.min(1_000_000, (left + 2) * (right + 2))
    }
  }
  const report = !trace.truncated && budget > 0 ? createReport(trace) : undefined
  let remaining = MAX_TEXT
  let linesLeft = MAX_LINES
  let line = 1
  let incomplete = trace.truncated
  const sections: { name: string; line: number; runs: { text: string; source: string | null }[] }[] = []
  trace.final.forEach(({ section, rendered }, i) => {
    if (section.retire || rendered === null || rendered === '') return
    if (sections.length >= MAX_SECTIONS || remaining <= 0 || linesLeft <= 0) { incomplete = true; return }
    const template = section.text.trim()
    const sameTemplate = template === rendered
    const removedHead = section.text.length - section.text.trimStart().length
    const head = section.text.slice(0, removedHead).match(/\n/g)?.length ?? 0
    const origins = report?.final[i]?.templateLineOrigins
    const display = splitLines(rendered)
    // Interpolation can insert new lines and identical strings. Only assign
    // exact unchanged outer lines; do not infer provenance within the change.
    const sourceLines = sameTemplate || origins === undefined ? [] : splitLines(template)
    let prefix = 0
    let suffix = 0
    if (sourceLines.length > 0) {
      const unique = (lines: string[]) => {
        const counts = new Map<string, number>()
        for (const text of lines) counts.set(text, (counts.get(text) ?? 0) + 1)
        return counts
      }
      const oldCounts = unique(sourceLines)
      const newCounts = unique(display)
      const matches = (a: string | undefined, b: string | undefined) =>
        a !== undefined && a === b && oldCounts.get(a) === 1 && newCounts.get(a) === 1
      while (matches(sourceLines[prefix], display[prefix])) prefix++
      while (suffix < Math.min(sourceLines.length, display.length) - prefix
        && matches(sourceLines.at(-suffix - 1), display.at(-suffix - 1))) suffix++
    }
    const runs: { text: string; source: string | null }[] = []
    let count = 0
    for (const part of display) {
      if (remaining <= 0 || linesLeft <= 0) { incomplete = true; break }
      const templateIndex = sameTemplate || count < prefix ? count
        : count >= display.length - suffix ? sourceLines.length - display.length + count : undefined
      const origin = templateIndex === undefined ? undefined : origins?.[head + templateIndex]
      const source = origin?.owner?.plugin.slice(0, 256) ?? null
      let text = part.slice(0, remaining)
      if (text.length < part.length) {
        incomplete = true
        if (/[\uD800-\uDBFF]$/u.test(text)) text = text.slice(0, -1)
        remaining = 0
      } else remaining -= text.length
      if (text === '') break
      const last = runs.at(-1)
      if (last?.source === source) last.text += text
      else runs.push({ text, source })
      count++; linesLeft--
    }
    if (count !== 0) {
      sections.push({ name: section.name.slice(0, 256), line, runs })
      line += count + 1
    }
  })
  return { mode: trace.mode ?? 'assembly', sequence: trace.sequence, incomplete, uncertain: report === undefined, sections }
}

export function promptDocumentResponse(document: (ReturnType<typeof promptDocument> & { captureId?: string; versions?: readonly { id: string; sequence: number }[] }) | undefined, status = 200): Response {
  return new Response(document ? JSON.stringify(document) : null, {
    status, headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
