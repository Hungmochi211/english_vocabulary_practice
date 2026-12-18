import { PhoneticSimilarityLevel } from '../providers/ai-provider.interface';
import type { PhoneticCandidateGroup } from '../services/phonetic-lookup.service';

const SIMILARITY_WEIGHT: Record<PhoneticSimilarityLevel, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

const CEFR_ORDER: Record<string, number> = {
  A1: 1,
  A2: 2,
  B1: 3,
  B2: 4,
};

function getMinCefrOrder(candidate: PhoneticCandidateGroup): number {
  let minOrder = 99;
  for (const entry of candidate.entries) {
    if (entry.cefrLevel && CEFR_ORDER[entry.cefrLevel] !== undefined) {
      minOrder = Math.min(minOrder, CEFR_ORDER[entry.cefrLevel]);
    }
  }
  return minOrder;
}

/**
 * Deterministic Ranking Rule (FR-010):
 * 1. phoneticSimilarity descending (high > medium > low)
 * 2. inOxford3000 descending (true > false)
 * 3. lowest CEFR level ascending (A1 -> A2 -> B1 -> B2)
 * 4. alphabetical word tie-breaker
 * Caps at top 5 candidates and assigns 1-based rank.
 */
export function rankPhoneticCandidates(
  candidates: PhoneticCandidateGroup[],
  maxResults = 5,
): PhoneticCandidateGroup[] {
  const deduped = new Map<string, PhoneticCandidateGroup>();
  for (const item of candidates) {
    const key = item.word.trim().toLowerCase();
    if (!key || deduped.has(key)) continue;
    deduped.set(key, item);
  }

  return Array.from(deduped.values())
    .sort((a, b) => {
      const simDiff =
        (SIMILARITY_WEIGHT[b.phoneticSimilarity] ?? 0) -
        (SIMILARITY_WEIGHT[a.phoneticSimilarity] ?? 0);
      if (simDiff !== 0) return simDiff;

      if (a.inOxford3000 !== b.inOxford3000) {
        return a.inOxford3000 ? -1 : 1;
      }

      const cefrDiff = getMinCefrOrder(a) - getMinCefrOrder(b);
      if (cefrDiff !== 0) return cefrDiff;

      return a.word.localeCompare(b.word);
    })
    .slice(0, maxResults)
    .map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));
}
