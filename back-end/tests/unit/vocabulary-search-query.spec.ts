import {
  resolvePartOfSpeechCandidates,
  VocabularyService,
} from '../../src/modules/vocabulary/services/vocabulary.service';

describe('VocabularyService UNION ALL query pushdown & POS normalization', () => {
  it('resolves shorthand and dotted POS inputs into exact VALID_PARTS_OF_SPEECH candidates', () => {
    expect(resolvePartOfSpeechCandidates('n')).toEqual(['n.']);
    expect(resolvePartOfSpeechCandidates('n.')).toEqual(['n.']);
    expect(resolvePartOfSpeechCandidates('ADJ')).toEqual(['adj.']);
    expect(resolvePartOfSpeechCandidates('article')).toEqual(['article', 'article.']);
    expect(resolvePartOfSpeechCandidates('modal v')).toEqual(['modal v.']);
  });

  it('pushes cefr_level_enum, part_of_speech = ANY(...), topic_id, and search predicates into each UNION ALL branch', async () => {
    const queryMock = jest
      .fn()
      .mockResolvedValueOnce([{ total: 1 }])
      .mockResolvedValueOnce([
        {
          id: 10,
          word: 'environment',
          cefrLevel: 'B1',
          estimatedCefr: 'B1',
          partOfSpeech: 'n.',
          senseNumber: 1,
          phonetic: '/ɪnˈvaɪrənmənt/',
          vietnameseMeaning: 'môi trường',
          exampleEn: 'Protect the environment.',
          exampleVi: 'Bảo vệ môi trường.',
          topicId: 11,
          topicName: 'Health & Environment',
          audioUrl: null,
          sourceType: 'oxford_3000',
          verificationStatus: null,
          contextualNoteVi: null,
        },
      ]);

    const service = new VocabularyService({ query: queryMock } as any);
    const res = await service.searchVocabularies({
      q: 'env',
      level: 'B1' as any,
      partOfSpeech: 'n',
      topicId: 11,
      source: 'all',
      page: 1,
      limit: 10,
    });

    expect((res as any).total).toBe(1);
    const executedSql: string = queryMock.mock.calls[1][0];
    const executedParams: unknown[] = queryMock.mock.calls[1][1];

    // No REPLACE(LOWER(part_of_speech)) anti-pattern
    expect(executedSql).not.toMatch(/REPLACE\s*\(\s*LOWER/i);
    // Exact enum comparison pushed into both branches
    expect(executedSql).toContain('v.cefr_level = $1::cefr_level_enum');
    expect(executedSql).toContain('ev.cefr_level = $1::cefr_level_enum');
    // POS uses = ANY($2::text[])
    expect(executedSql).toContain('v.part_of_speech = ANY($2::text[])');
    expect(executedSql).toContain('ev.part_of_speech = ANY($2::text[])');
    // Prefix/unaccent predicate pushed into both branches
    expect(executedSql).toContain('LOWER(v.word) LIKE $4');
    expect(executedSql).toContain('LOWER(ev.word) LIKE $4');
    expect(executedParams.slice(0, 3)).toEqual(['B1', ['n.'], 11]);
  });
});
