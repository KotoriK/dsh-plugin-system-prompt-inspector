export interface PromptDocumentData {
  sequence: number
  captureId: string
  versions?: readonly { id: string; sequence: number }[]
  mode?: 'committed' | 'assembly'
  incomplete: boolean
  uncertain: boolean
  sections: { name: string; line: number; runs: { source: string | null; text: string }[] }[]
}
export function project(data: PromptDocumentData) {
  let text = ''
  const runs: { source: string | null; section: string; start: number; end: number }[] = []
  for (const section of data.sections) {
    if (text) text += text.endsWith('\n') ? '\n' : '\n\n'
    let line = section.line
    for (const run of section.runs) {
      const count = Math.max(1, (run.text.match(/\n/g)?.length ?? 0) + (run.text.endsWith('\n') ? 0 : 1))
      runs.push({ source: run.source, section: section.name, start: line, end: line + count - 1 })
      text += run.text
      line += count
    }
  }
  return { text, runs }
}
