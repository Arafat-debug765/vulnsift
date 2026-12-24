import Anthropic from '@anthropic-ai/sdk';
import { buildFindingPrompt, systemPrompt } from './prompt';
import type { ReviewedFinding, SemgrepFinding } from './types';

const DEFAULT_MODEL = 'claude-opus-5-5';
const MAX_PROMPT_CHARS = 60_000; // one minified line can be megabytes

export interface Review {
  reviewed: ReviewedFinding;
  usage: { input: number; output: number };
}

let client: Anthropic | undefined;

function getClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error('ANTHROPIC_API_KEY is not set. Copy .env.example to .env and add your key.');
  }
  return (client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }));
}

/** Ask Claude to confirm or reject one candidate. Throws on API errors. */
export async function reviewFinding(finding: SemgrepFinding, context: string): Promise<Review> {
  const prompt = buildFindingPrompt(finding, context);
  const none = { input: 0, output: 0 };
  if (prompt.length > MAX_PROMPT_CHARS) {
    return { reviewed: noVerdict(finding, 'the code around it is too long'), usage: none };
  }
  const response = await getClient().messages.create({
    model: process.env.CLAUDE_MODEL || DEFAULT_MODEL,
    // Thinking tokens count against this; the JSON answer itself is short.
    max_tokens: 16000,
    system: systemPrompt(),
    messages: [{ role: 'user', content: prompt }],
  });
  const usage = { input: response.usage.input_tokens, output: response.usage.output_tokens };

  // The pinned SDK's types predate the "refusal" stop reason.
  if ((response.stop_reason as string) === 'refusal') {
    return { reviewed: noVerdict(finding, 'Claude declined'), usage };
  }
  const text = response.content.find((b) => b.type === 'text');
  const verdict = text?.type === 'text' ? parseVerdict(text.text) : null;
  if (!verdict) return { reviewed: noVerdict(finding, "Claude's reply was unusable"), usage };
  return { reviewed: { ...finding, ...verdict }, usage };
}

function noVerdict(finding: SemgrepFinding, reason: string): ReviewedFinding {
  return { ...finding, confirmed: false, unreviewed: true, confidence: 'low', llmExplanation: `Not reviewed: ${reason}.` };
}

type Verdict = Pick<ReviewedFinding, 'confirmed' | 'unsure' | 'confidence' | 'llmExplanation' | 'suggestedFix'>;

/** Null when the reply is not a usable verdict; callers must not read that as "safe". */
export function parseVerdict(raw: string): Verdict | null {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!['real', 'false_alarm', 'unsure'].includes(parsed?.verdict)) return null;
  return {
    confirmed: parsed.verdict === 'real',
    ...(parsed.verdict === 'unsure' && { unsure: true }),
    confidence: ['high', 'medium', 'low'].includes(parsed.confidence) ? parsed.confidence : 'low',
    llmExplanation: typeof parsed.explanation === 'string' ? parsed.explanation : '',
    suggestedFix: typeof parsed.suggestedFix === 'string' && parsed.suggestedFix.trim() ? parsed.suggestedFix : undefined,
  };
}
