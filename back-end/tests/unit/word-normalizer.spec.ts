import {
  buildLocalStemCandidates,
  mapEstimatedCefrToEnum,
  normalizeLookupToken,
  validateClassifiedEntry,
} from '../../src/modules/dictionary-ai/utils/word-normalizer.util';

describe('word-normalizer.util (006-dynamic-ai-dictionary)', () => {
  const topicByCode = new Map<string, number>([
    ['daily_life', 1],
    ['business_workplace', 10],
    ['science_technology', 14],
    ['health_environment', 11],
  ]);

  describe('normalizeLookupToken', () => {
    it('strips non-breaking spaces, outer punctuation, and lowercases cleanly', () => {
      expect(normalizeLookupToken('\u00A0"Sustainability,"\u00A0')).toEqual({
        normalized: 'sustainability',
        isContraction: false,
        strippedPossessive: false,
      });
      expect(normalizeLookupToken('Well-Known!')).toEqual({
        normalized: 'well-known',
        isContraction: false,
        strippedPossessive: false,
      });
    });

    it('strips trailing possessive apostrophe-s', () => {
      expect(normalizeLookupToken("company's")).toEqual({
        normalized: 'company',
        isContraction: false,
        strippedPossessive: true,
      });
    });

    it('identifies English contractions without classifying them as valid dictionary lemmas', () => {
      expect(normalizeLookupToken("don't")).toEqual({
        normalized: "don't",
        isContraction: true,
        strippedPossessive: false,
      });
      expect(normalizeLookupToken("isn't")).toEqual({
        normalized: "isn't",
        isContraction: true,
        strippedPossessive: false,
      });
    });

    it('rejects digits, symbols, blank slots, and accented Vietnamese tokens', () => {
      expect(normalizeLookupToken('_____')).toBeNull();
      expect(normalizeLookupToken('123!!')).toBeNull();
      expect(normalizeLookupToken('close2')).toBeNull();
      expect(normalizeLookupToken('xin')).not.toBeNull();
      expect(normalizeLookupToken('chào')).toBeNull();
      expect(normalizeLookupToken('   ')).toBeNull();
    });
  });

  describe('buildLocalStemCandidates', () => {
    it('produces exact conservative lemma candidates for regular inflections', () => {
      expect(buildLocalStemCandidates('employees')).toContain('employee');
      expect(buildLocalStemCandidates('studies')).toContain('study');
      expect(buildLocalStemCandidates('boxes')).toContain('box');
      expect(buildLocalStemCandidates('launched')).toContain('launch');
      expect(buildLocalStemCandidates('stopped')).toContain('stop');
      expect(buildLocalStemCandidates('making')).toContain('make');
      expect(buildLocalStemCandidates('running')).toContain('run');
      expect(buildLocalStemCandidates('went')).toContain('go');
    });

    it('does NOT falsely stem adverbs ending in -ly or tricky words', () => {
      expect(buildLocalStemCandidates('hardly')).not.toContain('hard');
      expect(buildLocalStemCandidates('lately')).not.toContain('late');
      expect(buildLocalStemCandidates('really')).not.toContain('real');
      expect(buildLocalStemCandidates('friendly')).not.toContain('friend');
      expect(buildLocalStemCandidates('early')).not.toContain('ear');
    });
  });

  describe('mapEstimatedCefrToEnum', () => {
    it('maps C1 and C2 down to B2 while preserving raw estimatedCefr', () => {
      expect(mapEstimatedCefrToEnum('C1')).toEqual({ cefrLevel: 'B2', estimatedCefr: 'C1' });
      expect(mapEstimatedCefrToEnum('C2')).toEqual({ cefrLevel: 'B2', estimatedCefr: 'C2' });
      expect(mapEstimatedCefrToEnum('B1')).toEqual({ cefrLevel: 'B1', estimatedCefr: 'B1' });
    });
  });

  describe('validateClassifiedEntry', () => {
    it('accepts clean valid AI classification and wraps phonetic slashes', () => {
      const res = validateClassifiedEntry(
        {
          shouldPersist: true,
          skipReason: 'none',
          lemma: '  Sustainability \u00A0',
          partOfSpeech: 'n.',
          estimatedCefr: 'C1',
          topicCode: 'health_environment',
          phonetic: 'səˌsteɪnəˈbɪləti',
          vietnameseMeaning: 'tính bền vững',
          contextualNoteVi: 'Danh từ chỉ khả năng duy trì lâu dài.',
          exampleEn: 'Sustainability matters for future cities.',
          exampleVi: 'Tính bền vững rất quan trọng đối với các thành phố tương lai.',
          confidence: 0.94,
        },
        topicByCode,
        1,
      );

      expect(res.valid).toBe(true);
      if (res.valid) {
        expect(res.entry.word).toBe('sustainability');
        expect(res.entry.cefrLevel).toBe('B2');
        expect(res.entry.estimatedCefr).toBe('C1');
        expect(res.entry.phonetic).toBe('/səˌsteɪnəˈbɪləti/');
        expect(res.entry.topicId).toBe(11);
      }
    });

    it('rejects dirty lemmas containing digits, parentheses, or invalid POS', () => {
      const dirty = validateClassifiedEntry(
        {
          shouldPersist: true,
          skipReason: 'none',
          lemma: 'bear (animal) 2',
          partOfSpeech: 'n.',
          estimatedCefr: 'A1',
          topicCode: 'daily_life',
          phonetic: '/beər/',
          vietnameseMeaning: 'con gấu',
          contextualNoteVi: null,
          exampleEn: 'A bear lives in the forest.',
          exampleVi: 'Một con gấu sống trong rừng.',
          confidence: 0.9,
        },
        topicByCode,
        1,
      );
      expect(dirty.valid).toBe(false);

      const badPos = validateClassifiedEntry(
        {
          shouldPersist: true,
          skipReason: 'none',
          lemma: 'sustainability',
          partOfSpeech: 'supernoun.',
          estimatedCefr: 'C1',
          topicCode: 'health_environment',
          phonetic: '/səˌsteɪnəˈbɪləti/',
          vietnameseMeaning: 'tính bền vững',
          contextualNoteVi: null,
          exampleEn: 'Sustainability matters.',
          exampleVi: 'Tính bền vững quan trọng.',
          confidence: 0.9,
        },
        topicByCode,
        1,
      );
      expect(badPos.valid).toBe(false);
    });

    it('falls back to hintTopicId when AI returns unknown topicCode', () => {
      const res = validateClassifiedEntry(
        {
          shouldPersist: true,
          skipReason: 'none',
          lemma: 'scalability',
          partOfSpeech: 'n.',
          estimatedCefr: 'C1',
          topicCode: 'non_existent_topic',
          phonetic: '/ˌskeɪləˈbɪləti/',
          vietnameseMeaning: 'khả năng mở rộng',
          contextualNoteVi: null,
          exampleEn: 'Scalability helps cloud apps grow.',
          exampleVi: 'Khả năng mở rộng giúp ứng dụng đám mây phát triển.',
          confidence: 0.88,
        },
        topicByCode,
        14,
      );

      expect(res.valid).toBe(true);
      if (res.valid) {
        expect(res.entry.topicId).toBe(14);
      }
    });
  });
});

