import Anthropic from '@anthropic-ai/sdk';
import { redactSecrets } from '../../skills/vulnsift/scripts/redact.mjs';
import { modelInUse, type Usage } from './cost';
import { buildFindingPrompt, systemPrompt } from './prompt';
import type { ReviewedFinding, SemgrepFinding } from './types';

const MAX_PROMPT_CHARS = 60_000; // one minified line can be megabytes

export interface Review {
  reviewed: ReviewedFinding;
  usage: Usage;
}

/** The API holds Claude to this shape, so a reply cannot be unreadable or carry anything else. */
const VERDICT_SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['real', 'false_alarm', 'unsure'] },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
    explanation: { type: 'string' },
    suggestedFix: { type: 'string' },
  },
  required: ['verdict', 'confidence', 'explanation', 'suggestedFix'],
  additionalProperties: false,
};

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
    model: modelInUse(),
    // Thinking tokens count against this; the JSON answer itself is short.
    max_tokens: 16000,
    // Every review shares these instructions. Cached, they cost a fraction of the price.
    system: [{ type: 'text', text: systemPrompt(), cache_control: { type: 'ephemeral' } }],
    output_config: { format: { type: 'json_schema', schema: VERDICT_SCHEMA } },
    messages: [{ role: 'user', content: prompt }],
  });
  const usage = {
    input: response.usage.input_tokens,
    output: response.usage.output_tokens,
    cacheRead: response.usage.cache_read_input_tokens ?? 0,
    cacheWrite: response.usage.cache_creation_input_tokens ?? 0,
  };

  if (response.stop_reason === 'refusal') {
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
    llmExplanation: typeof parsed.explanation === 'string' ? redactSecrets(parsed.explanation) : '',
    suggestedFix: typeof parsed.suggestedFix === 'string' && parsed.suggestedFix.trim() ? redactSecrets(parsed.suggestedFix) : undefined,
  };
}
