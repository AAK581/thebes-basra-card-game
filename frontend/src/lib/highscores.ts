// On-chain leaderboard client. The backend canister stores best score
// per player name and answers with a JSON text (the starter's Candid
// client only decodes primitives, and text is plenty for a top-10).
import { call, encodeEmpty, encodeTextNat, query } from '../thebes';

export interface HighScore {
  name: string;
  score: number;
}

// Memphis names are a 3–32 char stem plus the ".thebes" suffix.
export const MAX_NAME_LENGTH = 40;

function parseScores(raw: string): HighScore[] {
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error('leaderboard: malformed reply');
  return parsed.map((entry) => {
    const e = entry as { name?: unknown; score?: unknown };
    if (typeof e.name !== 'string' || typeof e.score !== 'number') {
      throw new Error('leaderboard: malformed entry');
    }
    return { name: e.name, score: e.score };
  });
}

export async function fetchHighScores(): Promise<HighScore[]> {
  const reply = await query('get_high_scores', encodeEmpty());
  return parseScores(String(reply));
}

/// Submit a score (an update, finalized on chain); resolves to the
/// refreshed top list.
export async function submitHighScore(name: string, score: number): Promise<HighScore[]> {
  const trimmed = name.trim();
  if (trimmed.length === 0) throw new Error('please enter a name');
  if (trimmed.length > MAX_NAME_LENGTH) {
    throw new Error(`name must be at most ${MAX_NAME_LENGTH} characters`);
  }
  const reply = await call('submit_score', encodeTextNat(trimmed, BigInt(score)));
  return parseScores(String(reply));
}
