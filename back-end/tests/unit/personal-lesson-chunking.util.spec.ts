import { chunkPersonalLessonIds } from '../../src/modules/reading-import/utils/personal-lesson-chunking.util';

describe('chunkPersonalLessonIds (Constitution v3.1.0)', () => {
  const makeIds = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);

  it('returns empty array when N = 0', () => {
    expect(chunkPersonalLessonIds([])).toEqual([]);
  });

  it.each([
    [1, [1]],
    [5, [5]],
    [14, [14]],
    [15, [15]],
    [18, [18]],
    [19, [19]],
    [20, [20]],
    [21, [11, 10]],
    [25, [13, 12]],
    [29, [15, 14]],
    [30, [15, 15]],
    [35, [18, 17]],
    [36, [18, 18]],
    [37, [18, 19]],
    [38, [18, 20]],
    [39, [13, 13, 13]],
    [44, [15, 15, 14]],
    [45, [15, 15, 15]],
    [54, [18, 18, 18]],
    [56, [18, 18, 20]],
    [57, [15, 14, 14, 14]],
    [60, [15, 15, 15, 15]],
  ])('chunks N = %i into exact sizes %j without losing or reordering IDs', (n, expectedSizes) => {
    const ids = makeIds(n);
    const chunks = chunkPersonalLessonIds(ids);

    expect(chunks.map((c) => c.wordCount)).toEqual(expectedSizes);
    expect(chunks.map((c) => c.chunkIndex)).toEqual(expectedSizes.map((_, i) => i + 1));
    expect(chunks.flatMap((c) => c.vocabIds)).toEqual(ids);
    for (const c of chunks) {
      expect(c.wordCount).toBeLessThanOrEqual(20);
      expect(c.vocabIds.length).toBe(c.wordCount);
    }
  });
});
