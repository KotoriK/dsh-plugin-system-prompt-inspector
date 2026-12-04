import type { PromptOwner, PromptTraceReport } from './trace-types.ts'

function label(owner: PromptOwner): string {
  return owner.fiber === null ? owner.plugin : `${owner.plugin} [#${owner.fiber}]`
}

export const splitLines = (text: string): string[] => text.match(/[^\n]*\n|[^\n]+$/g) ?? []

interface Hunk { startLine: number; removed: string[]; added: string[] }

/**
 * Exact, reversible line diff, preserving line endings. LCS matrix bounded to 1M
 * cells. Ties involving repeated lines are not independent evidence of authorship.
 * Hunk coordinates refer to the original text.
 */
export function lineDiff(before = '', after = ''): { hunks: Hunk[], coarse: boolean } {
  const a = splitLines(before)
  const b = splitLines(after)
  let head = 0
  while (head < a.length && head < b.length && a[head] === b[head]) head++
  let tail = 0
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
  const from = a.slice(head, a.length - tail)
  const to = b.slice(head, b.length - tail)
  if (!from.length && !to.length) return { hunks: [], coarse: false }
  const splice = { startLine: head + 1, removed: from, added: to }
  if (!from.length || !to.length) return { hunks: [splice], coarse: false }
  const width = to.length + 1
  const cells = (from.length + 1) * width
  if (cells > 1_000_000) return { hunks: [splice], coarse: true }
  const matrix = new Uint32Array(cells)
  const at = (i: number, j: number) => i * width + j
  for (let i = from.length - 1; i >= 0; i--) {
    for (let j = to.length - 1; j >= 0; j--) {
      matrix[at(i, j)] = from[i] === to[j]
        ? matrix[at(i + 1, j + 1)]! + 1
        : Math.max(matrix[at(i + 1, j)]!, matrix[at(i, j + 1)]!)
    }
  }
  const hunks: Hunk[] = []
  let hunk: Hunk | undefined
  let i = 0
  let j = 0
  while (i < from.length || j < to.length) {
    if (i < from.length && j < to.length && from[i] === to[j]) {
      i++; j++; hunk = undefined
      continue
    }
    if (hunk === undefined) {
      hunk = { startLine: head + i + 1, removed: [], added: [] }
      hunks.push(hunk)
    }
    if (i < from.length && (j === to.length || matrix[at(i + 1, j)]! >= matrix[at(i, j + 1)]!)) {
      hunk.removed.push(from[i++]!)
    } else {
      hunk.added.push(to[j++]!)
    }
  }
  return { hunks, coarse: false }
}

type Attribution = { readonly owner: PromptOwner | null, readonly precision: 'registry' | 'diff' | 'ambiguous' | 'unknown' }

export function createReport(trace: PromptTraceReport) {
  const attribution = new Map(trace.registered.map(({ section, owner }) => [
    section.name,
    splitLines(section.text).map((): Attribution => ({ owner, precision: 'registry' })),
  ]))
  const registered = new Map(attribution)
  const steps = trace.steps.map(step => ({
    ...step,
    sections: step.sections.map(change => {
      const diff = lineDiff(change.before?.text, change.after?.text)
      const prior = attribution.get(change.name) ?? splitLines(change.before?.text ?? '')
        .map((): Attribution => ({ owner: null, precision: 'unknown' }))
      if (change.after === undefined) attribution.delete(change.name)
      else {
        let updated = [...prior]
        // A repeated line can align in more than one position. Avoid stating
        // that an indistinguishable line definitely came from one author.
        const oldLines = splitLines(change.before?.text ?? '')
        const newLines = splitLines(change.after.text)
        const occurrences = (lines: string[]) => {
          const counts = new Map<string, number>()
          for (const line of lines) counts.set(line, (counts.get(line) ?? 0) + 1)
          return counts
        }
        const oldCounts = occurrences(oldLines)
        const newCounts = occurrences(newLines)
        const edits = new Set(diff.hunks.flatMap(hunk => [...hunk.added, ...hunk.removed]))
        for (const hunk of [...diff.hunks].reverse()) {
          const added = hunk.added.map((): Attribution => diff.coarse
            ? { owner: null, precision: 'unknown' }
            : { owner: step.owner, precision: 'diff' })
          const start = hunk.startLine - 1
          updated = updated.slice(0, start).concat(added, updated.slice(start + hunk.removed.length))
        }
        attribution.set(change.name, updated.map((origin, i): Attribution => {
          const line = newLines[i]!
          return edits.has(line) && ((oldCounts.get(line) ?? 0) > 1 || (newCounts.get(line) ?? 0) > 1)
            ? { owner: null, precision: 'ambiguous' }
            : origin
        }))
      }
      return { ...change, diff }
    }),
  }))
  return {
    ...trace,
    steps,
    final: trace.final.map(entry => ({
      ...entry,
      templateLineOrigins: splitLines(entry.section.text).map((_text, i): Attribution => {
        if (trace.truncated) return { owner: null, precision: 'unknown' }
        return (trace.complete ? registered : attribution).get(entry.section.name)?.[i]
          ?? { owner: null, precision: 'unknown' }
      }),
    })),
  }
}

export function summarize(trace: PromptTraceReport): string {
  const origins = new Map(trace.registered.map(entry => [entry.section.name, label(entry.owner)]))
  const edits = new Map<string, Set<string>>()
  const variables = new Map(trace.variables.map(entry => [entry.name, label(entry.owner)]))
  for (const step of trace.steps) {
    for (const name of step.variables) variables.set(name, label(step.owner))
    for (const change of step.sections) {
      if (change.after === undefined) {
        origins.delete(change.name)
        edits.delete(change.name)
      } else if (change.before === undefined) {
        origins.set(change.name, label(step.owner))
      } else {
        const names = edits.get(change.name) ?? new Set<string>()
        names.add(label(step.owner))
        edits.set(change.name, names)
      }
    }
  }
  const lines = ['Latest assembled system prompt (not session history or provider payload).']
  if (trace.complete) lines.push('Complete mode is active. Other sections, including inspector prepend/append, are suppressed.')
  if (trace.truncated) lines.push('Trace incomplete: observation budget exceeded or a listener recovered from a failure.')
  for (const { section, rendered } of trace.final) {
    if (!section.retire && rendered === '') continue
    const source = trace.complete
      ? trace.registered.find(entry => entry.section.name === section.name)
      : undefined
    const owner = source === undefined ? origins.get(section.name) ?? 'unknown' : label(source.owner)
    const contributors = trace.complete ? [] : [...(edits.get(section.name) ?? [])]
    lines.push(`• ${section.name}${section.retire ? ' (retired)' : ''}: ${owner}${contributors.length ? ` → ${contributors.join(', ')}` : ''}`)
  }
  if (variables.size) lines.push(`Variables: ${[...variables].map(([name, owner]) => `${name} ← ${owner}`).join(', ')}`)
  const output = lines.join('\n')
  return output.length > 12_000 ? output.slice(0, 12_000) + '\n[summary truncated]' : output
}
