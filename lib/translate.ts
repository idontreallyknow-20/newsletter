import Anthropic from '@anthropic-ai/sdk'
import { extractText, parseIssue, translationPrompt } from '@/lib/generation'

export const TRANSLATE_MODEL = 'claude-haiku-4-5'

/** Translate an issue to Simplified Chinese. Throws on failure or timeout. */
export async function translateIssue(client: Anthropic, subject: string, markdown: string, timeoutMs = 20_000) {
  const res = await client.messages.create({
    model: TRANSLATE_MODEL,
    max_tokens: 6000,
    messages: [{ role: 'user', content: translationPrompt(subject, markdown) }],
  }, { timeout: timeoutMs, maxRetries: 0 }) // the caller's time is budgeted for one try
  // Cut off at the limit, or refused: half an issue is worse than the English one.
  if (res.stop_reason !== 'end_turn' && res.stop_reason !== 'stop_sequence') throw new Error(`The translation stopped early (${res.stop_reason})`)
  return parseIssue(extractText(res.content), subject)
}
