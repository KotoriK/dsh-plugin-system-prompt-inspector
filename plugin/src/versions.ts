import { createHash, randomUUID } from 'node:crypto'
import type { PromptTraceReport } from './trace-types.ts'

export interface Capture {
  readonly id: string
  readonly report: PromptTraceReport
  readonly signature: string
  readonly units: number
}
const LIMIT = 6
const BUDGET = 8_000_000

/** Keep a bounded set of distinct observations in the current live Agent only. */
export function remember(previous: readonly Capture[], report: PromptTraceReport): readonly Capture[] {
  const hash = createHash('sha256')
  let units = 0
  const add = (value: unknown) => {
    const raw = JSON.stringify(value)
    units += raw.length
    hash.update(raw)
    hash.update('\0')
  }
  add([report.mode, report.complete, report.truncated])
  for (const entry of report.registered) add([entry.section, entry.owner.plugin])
  for (const step of report.steps) add([step.owner.plugin, step.phase, step.sections, step.variables])
  for (const entry of report.variables) add([entry.name, entry.owner.plugin])
  for (const entry of report.final) add(entry)
  const signature = hash.digest('hex')
  if (previous[0]?.signature === signature) return previous
  const captures: Capture[] = [{ id: randomUUID(), report, signature, units }]
  let used = units
  for (const capture of previous) {
    if (captures.length >= LIMIT || used + capture.units > BUDGET) break
    captures.push(capture)
    used += capture.units
  }
  return captures
}
