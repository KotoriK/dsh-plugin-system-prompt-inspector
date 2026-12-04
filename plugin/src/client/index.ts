import type { Context } from '@deepseek-ai/cordis'
import { mountPromptInspector } from './prompt-inspector-slot.ts'

export const name = 'prompt-inspector-ui'
export const inject = ['slots', 'locale', 'sessions', 'remote', 'remote.commands']
export function apply(ctx: Context): void {
  mountPromptInspector(ctx)
}
