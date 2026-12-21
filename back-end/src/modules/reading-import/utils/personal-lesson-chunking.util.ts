export interface PersonalLessonChunk<T = number> {
  chunkIndex: number;
  wordCount: number;
  vocabIds: T[];
}

/**
 * Splits a Reading Import Set's vocabulary IDs into pedagogically balanced chunks
 * according to Constitution v3.1.0 Principle II (scoped to 008-reading-import-library):
 * - N = 0          -> []
 * - 1 <= N <= 14   -> 1 standalone lesson (feature exception)
 * - 15 <= N <= 18  -> 1 standard lesson
 * - 19 <= N <= 20  -> 1 tail lesson (<= 20)
 * - N > 20         -> prefer 15..18 chunks with at most one tail <= 20;
 *                     for mathematically non-partitionable gaps (21..29, 39..44, 57..59),
 *                     split evenly into ceil(N / 18) balanced lessons (max diff 1, all <= 18).
 */
export function chunkPersonalLessonIds<T = number>(ids: readonly T[]): PersonalLessonChunk<T>[] {
  const n = ids.length;
  if (n === 0) return [];

  const sizes: number[] = [];

  if (n <= 20) {
    sizes.push(n);
  } else {
    const kMin = Math.ceil((n - 2) / 18);
    if (15 * kMin <= n) {
      if (n <= 18 * kMin) {
        const base = Math.floor(n / kMin);
        const rem = n % kMin;
        for (let i = 0; i < kMin; i++) {
          sizes.push(i < rem ? base + 1 : base);
        }
      } else {
        // 18*(kMin-1) + tail where tail is 19 or 20
        for (let i = 0; i < kMin - 1; i++) {
          sizes.push(18);
        }
        sizes.push(n - 18 * (kMin - 1));
      }
    } else {
      // Non-partitionable gap (e.g. 21..29, 39..44, 57..59): balanced ceil(n / 18) lessons <= 18
      const k = Math.ceil(n / 18);
      const base = Math.floor(n / k);
      const rem = n % k;
      for (let i = 0; i < k; i++) {
        sizes.push(i < rem ? base + 1 : base);
      }
    }
  }

  const result: PersonalLessonChunk<T>[] = [];
  let cursor = 0;
  sizes.forEach((size, idx) => {
    const slice = ids.slice(cursor, cursor + size);
    result.push({
      chunkIndex: idx + 1,
      wordCount: slice.length,
      vocabIds: slice,
    });
    cursor += size;
  });

  return result;
}
