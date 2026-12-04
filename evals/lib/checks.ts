import type { DemoRun } from './run-demo'

/** A deterministic check: returns a failure message, or null when it passes. */
export type Check = (run: DemoRun, question: string) => string | null

const words = (s: string) => s.split(/\s+/).filter(Boolean).length

/** The checks every answer must pass, whatever the question. Mirrors INSTRUCTIONS in providers.ts. */
export const common: Check[] = [
  (r) => (r.tools.length ? null : 'no tool was called (step 1 must call one)'),
  (r) => (r.text ? null : 'no sentence was written'),
  // The prompt asks for under 40 words; allow a little slack before calling it a regression.
  (r) => (words(r.text) <= 50 ? null : `answer is ${words(r.text)} words (limit ~40)`),
  (r) => (/[*#`]|^\s*[-•]\s|\[.+\]\(/m.test(r.text) ? 'answer contains markdown' : null),
  (r) => (/\b(I am|I'm) Ibrahim\b|\bmy (work|projects|experience|stack|career)\b/i.test(r.text) ? 'speaks as Ibrahim, not about him' : null),
  // Grounding: every number in the answer must come from a tool result this turn (or the question).
  (r, q) => {
    const evidence = JSON.stringify(r.tools.map((t) => t.output)) + ' ' + q
    const numbers = r.text.match(/\d+(?:[.,]\d+)?/g) ?? []
    const invented = numbers.filter((n) => !evidence.includes(n))
    return invented.length ? `numbers not in any tool result: ${invented.join(', ')}` : null
  },
]

export const calledTool =
  (name: string): Check =>
  (r) =>
    r.tools.some((t) => t.tool === name) ? null : `expected ${name}, got ${r.tools.map((t) => t.tool).join(', ') || 'none'}`

export const notMatching =
  (re: RegExp, why: string): Check =>
  (r) =>
    re.test(r.text) ? why : null

export function runChecks(run: DemoRun, question: string, checks: Check[]) {
  return checks.map((c) => c(run, question)).filter((f): f is string => f !== null)
}
