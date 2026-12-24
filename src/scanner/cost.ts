/** Tokens billed at each rate. `input` leaves out the cached ones. */
export interface Usage {
  input: number;
  output: number;
  cacheRead?: number;
  cacheWrite?: number;
}

export const DEFAULT_MODEL = 'claude-opus-5-5';

/**
 * USD per million tokens: input, cache write, cache read, output.
 * https://platform.claude.com/docs/en/about-claude/pricing
 */
const PRICES: Record<string, [number, number, number, number]> = {
  'claude-opus-5-6': [4, 5, 0.2, 20],
  'claude-opus-5-5': [4, 5, 0.2, 20],
  'claude-sonnet-5-6': [2, 2.5, 0.1, 10],
  'claude-sonnet-5-5': [2, 2.5, 0.1, 10],
  'claude-haiku-5-5': [0.1, 0.125, 0.01, 0.5], // for prompts up to 100,000 tokens; ours are far smaller
};

export function modelInUse(): string {
  return process.env.CLAUDE_MODEL || DEFAULT_MODEL;
}

/** Cost in USD, or null for a model without a known price. */
export function costOf(usage: Usage, model = modelInUse()): number | null {
  const price = PRICES[model];
  if (!price) return null;
  const amounts = [usage.input, usage.cacheWrite ?? 0, usage.cacheRead ?? 0, usage.output];
  return amounts.reduce((sum, tokens, i) => sum + tokens * price[i], 0) / 1e6;
}

/** Spending limit per scan in USD. No limit when unset. */
export function maxCost(): number {
  const raw = process.env.VULNSIFT_MAX_COST_USD;
  if (!raw) return Infinity;
  const limit = Number(raw);
  if (!(limit > 0)) throw new Error('VULNSIFT_MAX_COST_USD must be a number above 0.');
  if (costOf({ input: 0, output: 0 }) === null) {
    throw new Error(`VULNSIFT_MAX_COST_USD cannot be enforced: the price of ${modelInUse()} is not known. Unset it or use a listed model.`);
  }
  return limit;
}
