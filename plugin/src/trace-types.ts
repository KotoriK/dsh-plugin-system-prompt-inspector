import type { AssembledSection, AssembleContext } from '@deepseek-ai/dsh-system-prompt'
export interface PromptOwner { plugin: string; fiber: number | null }
export interface PromptTraceReport {
  sequence: number
  mode?: 'committed'
  registered: readonly { section: AssembledSection; owner: PromptOwner }[]
  steps: readonly { owner: PromptOwner; phase: 'before-next' | 'return' | 'finalize'; sections: readonly {
    name: string; before?: AssembledSection; after?: AssembledSection
  }[]; variables: readonly string[] }[]
  variables: readonly { name: string; owner: PromptOwner }[]
  final: readonly { section: AssembledSection; rendered: string | null }[]
  complete: boolean
  truncated: boolean
}
export type ObserveAssembly = (listener: (context: AssembleContext, report: PromptTraceReport) => void) => () => void
