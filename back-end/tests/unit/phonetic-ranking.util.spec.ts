import { rankPhoneticCandidates } from '../../src/modules/ai-chat/utils/phonetic-ranking.util';
import { PhoneticCandidateGroup } from '../../src/modules/ai-chat/services/phonetic-lookup.service';

function makeCandidate(
  overrides: Partial<PhoneticCandidateGroup> & { word: string },
): PhoneticCandidateGroup {
  return {
    rank: 0,
    inOxford3000: true,
    phoneticSimilarity: 'medium',
    pronunciationHint: 'hint',
    entries: [
      {
        vocabularyId: 1,
        partOfSpeech: 'v.',
        cefrLevel: 'B1',
        phonetic: '/test/',
        audioUrl: null,
        vietnameseMeaning: 'nghĩa',
        dbExample: null,
        aiExamples: [],
      },
    ],
    ...overrides,
  };
}

describe('rankPhoneticCandidates Unit Tests (T014 — FR-010)', () => {
  it('Sorts by phoneticSimilarity (high > medium > low), then inOxford3000 (true > false), then CEFR (A1 -> B2)', () => {
    const unsorted: PhoneticCandidateGroup[] = [
      makeCandidate({
        word: 'desire',
        phoneticSimilarity: 'medium',
        inOxford3000: true,
        entries: [{ vocabularyId: 3, partOfSpeech: 'n.', cefrLevel: 'B2', phonetic: '/dɪˈzaɪər/', audioUrl: null, vietnameseMeaning: 'khao khát', dbExample: null, aiExamples: [] }],
      }),
      makeCandidate({
        word: 'diside',
        phoneticSimilarity: 'high',
        inOxford3000: false,
        entries: [{ vocabularyId: null, partOfSpeech: 'n.', cefrLevel: null, phonetic: '/.../', audioUrl: null, vietnameseMeaning: 'ngoài kho', dbExample: null, aiExamples: [] }],
      }),
      makeCandidate({
        word: 'design',
        phoneticSimilarity: 'high',
        inOxford3000: true,
        entries: [{ vocabularyId: 2, partOfSpeech: 'v.', cefrLevel: 'A2', phonetic: '/dɪˈzaɪn/', audioUrl: null, vietnameseMeaning: 'thiết kế', dbExample: null, aiExamples: [] }],
      }),
      makeCandidate({
        word: 'decide',
        phoneticSimilarity: 'high',
        inOxford3000: true,
        entries: [{ vocabularyId: 1, partOfSpeech: 'v.', cefrLevel: 'A1', phonetic: '/dɪˈsaɪd/', audioUrl: null, vietnameseMeaning: 'quyết định', dbExample: null, aiExamples: [] }],
      }),
      makeCandidate({
        word: 'rigid',
        phoneticSimilarity: 'low',
        inOxford3000: false,
        entries: [{ vocabularyId: null, partOfSpeech: 'adj.', cefrLevel: null, phonetic: '/ˈrɪdʒɪd/', audioUrl: null, vietnameseMeaning: 'cứng nhắc', dbExample: null, aiExamples: [] }],
      }),
    ];

    const ranked = rankPhoneticCandidates(unsorted);

    expect(ranked.map((r) => r.word)).toEqual([
      'decide', // high, oxford=true, A1
      'design', // high, oxford=true, A2
      'diside', // high, oxford=false
      'desire', // medium, oxford=true, B2
      'rigid',  // low, oxford=false
    ]);
    expect(ranked.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5]);
  });

  it('Caps output strictly at top 5 candidates and uses lowest CEFR across multi-POS entries', () => {
    const candidates: PhoneticCandidateGroup[] = [
      makeCandidate({
        word: 'close',
        phoneticSimilarity: 'high',
        entries: [
          { vocabularyId: 10, partOfSpeech: 'n.', cefrLevel: 'B2', phonetic: '/kləʊz/', audioUrl: null, vietnameseMeaning: 'hồi kết', dbExample: null, aiExamples: [] },
          { vocabularyId: 11, partOfSpeech: 'v.', cefrLevel: 'A1', phonetic: '/kləʊz/', audioUrl: null, vietnameseMeaning: 'đóng', dbExample: null, aiExamples: [] },
        ],
      }),
      makeCandidate({ word: 'cloth', phoneticSimilarity: 'high', entries: [{ vocabularyId: 12, partOfSpeech: 'n.', cefrLevel: 'B1', phonetic: '/klɒθ/', audioUrl: null, vietnameseMeaning: 'vải', dbExample: null, aiExamples: [] }] }),
      makeCandidate({ word: 'cloud', phoneticSimilarity: 'medium' }),
      makeCandidate({ word: 'clown', phoneticSimilarity: 'medium' }),
      makeCandidate({ word: 'clock', phoneticSimilarity: 'low' }),
      makeCandidate({ word: 'clone', phoneticSimilarity: 'low' }),
      makeCandidate({ word: 'clove', phoneticSimilarity: 'low' }),
    ];

    const ranked = rankPhoneticCandidates(candidates);
    expect(ranked).toHaveLength(5);
    expect(ranked[0].word).toBe('close');
    expect(ranked[0].rank).toBe(1);
    expect(ranked[4].rank).toBe(5);
  });
});
