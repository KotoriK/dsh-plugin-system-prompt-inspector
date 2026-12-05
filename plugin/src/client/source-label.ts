export const hue = (value: string): number => {
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619)
  return (hash >>> 0) % 360
}
export const originMarkdown = (text: string) => text.replace(/[\\`*_{}\[\]()<>#+.!|]/g, '\\$&')
