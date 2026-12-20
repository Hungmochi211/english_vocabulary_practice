import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { createAppQueryClient } from '@/app/queryClient';
import { AuthProvider } from '@/app/AuthProvider';
import { ToastProvider } from '@/components/common/CommonUi';
import { AppRoutes } from '@/app/router';
import { setStoredSession } from '@/services/api/httpClient';
import { API_BASE, mockLearnerUser } from '../mocks/handlers';
import { server } from '../mocks/server';

function renderPosClozeApp(initialPath = '/review/pos-cloze') {
  setStoredSession({
    accessToken: 'mock-access-learner',
    refreshToken: 'mock-refresh-learner',
    expiresInSeconds: 900,
    user: mockLearnerUser,
  });
  const client = createAppQueryClient();
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('005 - 4-POS Contextual Cloze UI & Inline AI Tutor Integration', () => {
  it('completes full Stitch LingoQuest flow: Hub -> Socratic Hint -> Wrong Check -> AI Mistake Diagnosis -> AI Word Family Map -> Summary', async () => {
    const sampleOptions = [
      {
        label: 'A' as const,
        formId: 101,
        word: 'prediction',
        displayText: 'prediction',
        partOfSpeech: 'n.' as const,
        sourceType: 'oxford_3000' as const,
        sourceTag: 'OX B1',
        vocabularyId: 500,
        vietnameseMeaning: 'sự dự đoán',
        morphologicalSuffix: '-tion',
        phonetic: '/prɪˈdɪkʃn/',
        audioUrl: null,
      },
      {
        label: 'B' as const,
        formId: 103,
        word: 'predictable',
        displayText: 'predictable',
        partOfSpeech: 'adj.' as const,
        sourceType: 'extension' as const,
        sourceTag: '+ext',
        vocabularyId: null,
        vietnameseMeaning: 'có thể dự đoán được',
        morphologicalSuffix: '-able',
        phonetic: null,
        audioUrl: null,
      },
      {
        label: 'C' as const,
        formId: 102,
        word: 'predict',
        displayText: 'predict',
        partOfSpeech: 'v.' as const,
        sourceType: 'oxford_3000' as const,
        sourceTag: 'OX A2',
        vocabularyId: 501,
        vietnameseMeaning: 'dự đoán',
        morphologicalSuffix: 'zero_derivation',
        phonetic: '/prɪˈdɪkt/',
        audioUrl: null,
      },
      {
        label: 'D' as const,
        formId: 104,
        word: 'predictably',
        displayText: 'predictably',
        partOfSpeech: 'adv.' as const,
        sourceType: 'extension' as const,
        sourceTag: '+ext',
        vocabularyId: null,
        vietnameseMeaning: 'một cách dễ đoán',
        morphologicalSuffix: '-ably/-ibly',
        phonetic: null,
        audioUrl: null,
      },
    ];

    server.use(
      http.get(`${API_BASE}/pos-practice/filters`, () =>
        HttpResponse.json({
          success: true,
          data: {
            totalQuestions: 254,
            homographQuestions: 84,
            sentenceInitialQuestions: 5,
            topics: [
              {
                topicId: 9,
                code: 'academic_education',
                name: 'Academic & Education',
                nameVi: 'Học thuật & Giáo dục chuyên sâu',
                questionCount: 16,
              },
            ],
            levels: [
              { level: 'A1', count: 46 },
              { level: 'A2', count: 56 },
              { level: 'B1', count: 76 },
              { level: 'B2', count: 76 },
            ],
            partsOfSpeech: [
              { partOfSpeech: 'n.', count: 59 },
              { partOfSpeech: 'v.', count: 48 },
              { partOfSpeech: 'adj.', count: 64 },
              { partOfSpeech: 'adv.', count: 83 },
            ],
          },
          error: null,
        }),
      ),
      http.get(`${API_BASE}/pos-practice/confusion-matrix`, () =>
        HttpResponse.json({
          success: true,
          data: {
            totalAnswered: 12,
            totalCorrect: 8,
            overallAccuracyPercentage: 66.67,
            matrix: {
              'n.': { 'n.': 4, 'v.': 0, 'adj.': 1, 'adv.': 0 },
              'v.': { 'n.': 0, 'v.': 2, 'adj.': 0, 'adv.': 0 },
              'adj.': { 'n.': 0, 'v.': 0, 'adj.': 1, 'adv.': 1 },
              'adv.': { 'n.': 0, 'v.': 0, 'adj.': 2, 'adv.': 1 },
            },
            accuracyByPos: [
              { partOfSpeech: 'n.', total: 5, correct: 4, accuracyPercentage: 80 },
              { partOfSpeech: 'v.', total: 2, correct: 2, accuracyPercentage: 100 },
              { partOfSpeech: 'adj.', total: 2, correct: 1, accuracyPercentage: 50 },
              { partOfSpeech: 'adv.', total: 3, correct: 1, accuracyPercentage: 33.33 },
            ],
            topConfusedPairs: [{ expectedPos: 'adv.', selectedPos: 'adj.', count: 2 }],
            weakGrammarClues: [
              { grammarClueTag: 'verb_manner_ADV', total: 3, wrongCount: 2, accuracyPercentage: 33.33 },
            ],
          },
          error: null,
        }),
      ),
      http.get(`${API_BASE}/pos-practice/history`, () =>
        HttpResponse.json({ success: true, data: [], error: null }),
      ),
      http.get(`${API_BASE}/pos-practice/attempts/in-progress`, () =>
        HttpResponse.json({ success: true, data: [], error: null }),
      ),
      http.post(`${API_BASE}/pos-practice/attempts/start`, () =>
        HttpResponse.json(
          {
            success: true,
            data: {
              attemptId: 50,
              mode: 'standard',
              status: 'in_progress',
              totalQuestions: 1,
              startedAt: '2026-12-19T09:00:00Z',
              questions: [
                {
                  questionId: 1,
                  questionCode: 'POS-001',
                  wordFamilyId: 1,
                  rootWord: 'predict',
                  coreMeaningVi: 'dự đoán',
                  topicId: 9,
                  topicName: 'Academic & Education',
                  topicNameVi: 'Học thuật & Giáo dục chuyên sâu',
                  cefrLevel: 'A2',
                  sentenceTemplate: 'The weather bureau made an accurate _____ about the storm.',
                  grammarClueTag: 'det_adj_NOUN',
                  requiresPosLabel: false,
                  capitalizeOptions: false,
                  options: sampleOptions.map((o) => ({
                    label: o.label,
                    formId: o.formId,
                    displayText: o.displayText,
                    word: o.word,
                    partOfSpeech: null,
                    sourceType: o.sourceType,
                    sourceTag: o.sourceTag,
                  })),
                },
              ],
            },
            error: null,
          },
          { status: 201 },
        ),
      ),
      http.post(`${API_BASE}/pos-practice/questions/1/ai-hint`, () =>
        HttpResponse.json({
          success: true,
          data: {
            questionId: 1,
            tier: 1,
            cached: true,
            hint: {
              tier: 1,
              syntacticClue: 'Quan sát cụm "an accurate _____" ngay trước chỗ trống.',
              socraticQuestion: 'Sau mạo từ và tính từ, bạn cần từ loại nào?',
              suffixTip: null,
            },
            quota: {
              dailyUsed: 0,
              dailyLimit: 30,
              dailyRemaining: 30,
              minuteUsed: 1,
              minuteLimit: 5,
              resetAtUtc7: '2026-12-19T23:59:59+07:00',
            },
          },
          error: null,
        }),
      ),
      http.post(`${API_BASE}/pos-practice/attempts/50/check-answer`, () =>
        HttpResponse.json({
          success: true,
          data: {
            attemptId: 50,
            questionId: 1,
            questionCode: 'POS-001',
            wordFamilyId: 1,
            rootWord: 'predict',
            coreMeaningVi: 'dự đoán',
            sentenceTemplate: 'The weather bureau made an accurate _____ about the storm.',
            completedSentence: 'The weather bureau made an accurate prediction about the storm.',
            translationVi: 'Cơ quan khí tượng đã đưa ra dự đoán chính xác về cơn bão.',
            explanationVi: "Sau mạo từ 'an' và tính từ 'accurate' cần một danh từ (n.).",
            grammarClueTag: 'det_adj_NOUN',
            expectedFormId: 101,
            expectedPos: 'n.',
            selectedFormId: 103,
            selectedPos: 'adj.',
            isCorrect: false,
            hintUsed: true,
            responseTimeMs: 3200,
            options: sampleOptions,
          },
          error: null,
        }),
      ),
      http.post(`${API_BASE}/pos-practice/questions/1/ai-explain-mistake`, () =>
        HttpResponse.json({
          success: true,
          data: {
            questionId: 1,
            selectedFormId: 103,
            expectedFormId: 101,
            cached: true,
            diagnosis: {
              whySelectedWrong: 'predictable là tính từ nên không làm danh từ trung tâm sau "an accurate".',
              correctRuleFormula: 'a/an + adj. + [NOUN]',
              exampleWithSelectedWord: {
                en: 'The movie plot was very predictable.',
                vi: 'Cốt truyện bộ phim rất dễ đoán.',
              },
            },
            quota: {
              dailyUsed: 0,
              dailyLimit: 30,
              dailyRemaining: 30,
              minuteUsed: 2,
              minuteLimit: 5,
              resetAtUtc7: '2026-12-19T23:59:59+07:00',
            },
          },
          error: null,
        }),
      ),
      http.post(`${API_BASE}/pos-practice/word-families/1/ai-map`, () =>
        HttpResponse.json({
          success: true,
          data: {
            wordFamilyId: 1,
            rootWord: 'predict',
            cached: false,
            familyMap: {
              rootAnalysis: 'Họ từ gốc predict gồm 4 dạng Danh - Động - Tính - Trạng.',
              formsBreakdown: [
                { partOfSpeech: 'n.', word: 'prediction', pattern: '-tion', meaningVi: 'sự dự đoán' },
                { partOfSpeech: 'v.', word: 'predict', pattern: 'gốc', meaningVi: 'dự đoán' },
                { partOfSpeech: 'adj.', word: 'predictable', pattern: '-able', meaningVi: 'có thể dự đoán' },
                { partOfSpeech: 'adv.', word: 'predictably', pattern: '-ably', meaningVi: 'một cách dễ đoán' },
              ],
              nuanceWarnings: [],
            },
            quota: {
              dailyUsed: 1,
              dailyLimit: 30,
              dailyRemaining: 29,
              minuteUsed: 3,
              minuteLimit: 5,
              resetAtUtc7: '2026-12-19T23:59:59+07:00',
            },
          },
          error: null,
        }),
      ),
      http.post(`${API_BASE}/pos-practice/attempts/50/submit`, () =>
        HttpResponse.json({
          success: true,
          data: {
            attemptId: 50,
            status: 'submitted',
            totalQuestions: 1,
            correctCount: 0,
            scorePercentage: 0,
            sm2Modified: false,
            submittedAt: '2026-12-19T09:02:00Z',
            streak: { currentStreak: 4, longestStreak: 9, streakQualified: false },
            results: [
              {
                questionId: 1,
                questionCode: 'POS-001',
                wordFamilyId: 1,
                rootWord: 'predict',
                coreMeaningVi: 'dự đoán',
                sentenceTemplate: 'The weather bureau made an accurate _____ about the storm.',
                completedSentence: 'The weather bureau made an accurate prediction about the storm.',
                translationVi: 'Cơ quan khí tượng đã đưa ra dự đoán chính xác về cơn bão.',
                explanationVi: "Sau mạo từ 'an' và tính từ 'accurate' cần một danh từ (n.).",
                grammarClueTag: 'det_adj_NOUN',
                expectedFormId: 101,
                expectedPos: 'n.',
                selectedFormId: 103,
                selectedPos: 'adj.',
                isCorrect: false,
                hintUsed: true,
                responseTimeMs: 3200,
                options: sampleOptions,
              },
            ],
          },
          error: null,
        }),
      ),
    );

    const user = userEvent.setup();
    renderPosClozeApp('/review/pos-cloze');

    // 1. Hub renders filters & 4x4 Confusion Matrix
    expect(
      await screen.findByRole('heading', { name: /Luyện Điền Từ Loại/i }),
    ).toBeInTheDocument();
    expect(await screen.findByText(/Ma trận Chẩn đoán Từ loại/i)).toBeInTheDocument();

    // 2. Start practice session
    await user.click(screen.getByRole('button', { name: /Bắt đầu luyện/i }));
    expect(
      await screen.findByRole('heading', { name: /Chọn từ còn khuyết vào chỗ trống/i }),
    ).toBeInTheDocument();

    // Verify dedicated Right AI Sidebar exists and A/B/C/D chips hide POS labels before check
    expect(screen.getByLabelText(/Bảng Trợ giảng AI/i)).toBeInTheDocument();
    const grid = screen.getByTestId('pos-practice-grid');
    expect(grid.className).toContain('items-start');
    expect(grid.className).not.toContain('items-stretch');
    expect(screen.getByTestId('pos-check-action-bar').className).not.toContain('mt-auto');
    // Mobile (< lg): pre-check places compact AI hint slot above options (order-2 vs order-3) and hides desktop 220px cat stage
    expect(screen.getByTestId('pos-ai-companion-slot').className).toContain('order-2');
    expect(screen.getByTestId('pos-options-and-actions').className).toContain('order-3');
    expect(screen.getByTestId('pos-ai-cat-stage').className).toContain('hidden');
    expect(screen.getByTestId('pos-ai-cat-stage').className).toContain('lg:flex');
    const chipPredictable = screen.getByRole('button', { name: /predictable/i });
    expect(chipPredictable.textContent).not.toMatch(/\((n|v|adj|adv)\.\)/);

    // 3. Request AI Socratic Hint (Tier 1) from Right Sidebar before checking
    await user.click(screen.getByRole('button', { name: /Gợi ý AI Socratic/i }));
    expect(
      await screen.findByText(/Quan sát cụm "an accurate _____"/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Tức thì từ Cache/i)).toBeInTheDocument();

    // 4. Select wrong word chip "predictable" -> Click "Kiểm tra"
    await user.click(chipPredictable);
    await user.click(screen.getByRole('button', { name: /^Kiểm tra$/i }));

    // 5. Duolingo Coral Red Feedback Banner slides up & mobile order prioritizes Options/Feedback above post-check AI cards
    expect(await screen.findByText(/Chưa đúng rồi!/i)).toBeInTheDocument();
    expect(screen.getByTestId('pos-options-and-actions').className).toContain('order-2');
    expect(screen.getByTestId('pos-ai-companion-slot').className).toContain('order-3');

    // 6. Ask AI Contrastive Mistake Diagnosis in Right Sidebar
    await user.click(
      screen.getByRole('button', { name: /AI giải thích vì sao.*predictable.*sai/i }),
    );
    expect(await screen.findByText(/Công thức neo: a\/an \+ adj\. \+ \[NOUN\]/i)).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, el) =>
          el?.tagName === 'P' &&
          /The movie plot was very predictable\./i.test(el.textContent ?? ''),
      ),
    ).toBeInTheDocument();

    // 7. Ask AI Word Family 4-POS Map in Right Sidebar
    await user.click(screen.getByRole('button', { name: /Bản đồ 4 từ loại/i }));
    expect(await screen.findByText(/Họ từ gốc predict gồm 4 dạng/i)).toBeInTheDocument();

    // 8. Finish attempt -> Summary screen
    await user.click(screen.getByRole('button', { name: /Hoàn tất & Xem tổng kết/i }));
    expect(await screen.findByText(/Hoàn tất phiên luyện từ loại!/i)).toBeInTheDocument();
  });

  it('shows Resume Banner for an in-progress attempt and resumes directly at the next unanswered question', async () => {
    window.sessionStorage.clear();
    server.use(
      http.get(`${API_BASE}/pos-practice/filters`, () =>
        HttpResponse.json({
          success: true,
          data: {
            totalQuestions: 254,
            homographQuestions: 84,
            sentenceInitialQuestions: 5,
            topics: [
              {
                topicId: 9,
                code: 'academic_education',
                name: 'Academic & Education',
                nameVi: 'Học thuật & Giáo dục chuyên sâu',
                questionCount: 16,
              },
            ],
            levels: [{ level: 'B1', count: 76 }],
            partsOfSpeech: [{ partOfSpeech: 'adv.', count: 83 }],
          },
          error: null,
        }),
      ),
      http.get(`${API_BASE}/pos-practice/confusion-matrix`, () =>
        HttpResponse.json({
          success: true,
          data: {
            totalAnswered: 0,
            totalCorrect: 0,
            overallAccuracyPercentage: 0,
            matrix: {
              'n.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
              'v.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
              'adj.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
              'adv.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
            },
            accuracyByPos: [],
            topConfusedPairs: [],
            weakGrammarClues: [],
          },
          error: null,
        }),
      ),
      http.get(`${API_BASE}/pos-practice/history`, () =>
        HttpResponse.json({ success: true, data: [], error: null }),
      ),
      http.get(`${API_BASE}/pos-practice/attempts/in-progress`, () =>
        HttpResponse.json({
          success: true,
          data: [
            {
              attemptId: 99,
              topicId: 9,
              topicName: 'Academic & Education',
              topicNameVi: 'Học thuật & Giáo dục chuyên sâu',
              cefrLevel: 'B1',
              targetPos: null,
              mode: 'standard',
              status: 'in_progress',
              totalQuestions: 2,
              answeredCount: 1,
              startedAt: '2026-12-19T09:00:00Z',
            },
          ],
          error: null,
        }),
      ),
      http.get(`${API_BASE}/pos-practice/attempts/99`, () =>
        HttpResponse.json({
          success: true,
          data: {
            attemptId: 99,
            mode: 'standard',
            status: 'in_progress',
            totalQuestions: 2,
            answeredCount: 1,
            nextQuestionIndex: 1,
            startedAt: '2026-12-19T09:00:00Z',
            questions: [
              {
                questionId: 1,
                questionCode: 'POS-001',
                wordFamilyId: 1,
                rootWord: 'predict',
                coreMeaningVi: 'dự đoán',
                topicId: 9,
                topicName: 'Academic & Education',
                topicNameVi: 'Học thuật & Giáo dục chuyên sâu',
                cefrLevel: 'A2',
                sentenceTemplate: 'made an accurate _____ about the storm.',
                grammarClueTag: 'det_adj_NOUN',
                requiresPosLabel: false,
                capitalizeOptions: false,
                options: [
                  { label: 'A', formId: 101, displayText: 'prediction', word: 'prediction', partOfSpeech: null, sourceType: 'oxford_3000', sourceTag: 'OX B1' },
                ],
              },
              {
                questionId: 2,
                questionCode: 'POS-002',
                wordFamilyId: 2,
                rootWord: 'define',
                coreMeaningVi: 'định nghĩa',
                topicId: 9,
                topicName: 'Academic & Education',
                topicNameVi: 'Học thuật & Giáo dục chuyên sâu',
                cefrLevel: 'B1',
                sentenceTemplate: 'You should _____ review the glossary.',
                grammarClueTag: 'aux_ADV_verb',
                requiresPosLabel: false,
                capitalizeOptions: false,
                options: [
                  { label: 'A', formId: 201, displayText: 'definition', word: 'definition', partOfSpeech: null, sourceType: 'oxford_3000', sourceTag: 'OX B1' },
                  { label: 'B', formId: 202, displayText: 'define', word: 'define', partOfSpeech: null, sourceType: 'oxford_3000', sourceTag: 'OX B1' },
                  { label: 'C', formId: 203, displayText: 'definite', word: 'definite', partOfSpeech: null, sourceType: 'oxford_3000', sourceTag: 'OX B1' },
                  { label: 'D', formId: 204, displayText: 'definitely', word: 'definitely', partOfSpeech: null, sourceType: 'oxford_3000', sourceTag: 'OX A2' },
                ],
              },
            ],
            checkedResults: [],
          },
          error: null,
        }),
      ),
    );

    const user = userEvent.setup();
    renderPosClozeApp('/review/pos-cloze');

    expect(await screen.findByText(/Phiên đang làm dở/i)).toBeInTheDocument();
    expect(screen.getByText(/Đã hoàn thành 1\/2 câu/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Tiếp tục câu 2\/2/i }));
    expect(await screen.findByText(/Câu 2 \/ 2/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /definitely/i })).toBeInTheDocument();
  });

  it('asks confirmation with sad cat animation before exiting an active session', async () => {
    window.sessionStorage.clear();
    server.use(
      http.get(`${API_BASE}/pos-practice/filters`, () =>
        HttpResponse.json({
          success: true,
          data: {
            totalQuestions: 254,
            homographQuestions: 84,
            sentenceInitialQuestions: 5,
            topics: [],
            levels: [{ level: 'B1', count: 76 }],
            partsOfSpeech: [{ partOfSpeech: 'n.', count: 59 }],
          },
          error: null,
        }),
      ),
      http.get(`${API_BASE}/pos-practice/confusion-matrix`, () =>
        HttpResponse.json({
          success: true,
          data: {
            totalAnswered: 0,
            totalCorrect: 0,
            overallAccuracyPercentage: 0,
            matrix: {
              'n.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
              'v.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
              'adj.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
              'adv.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
            },
            accuracyByPos: [],
            topConfusedPairs: [],
            weakGrammarClues: [],
          },
          error: null,
        }),
      ),
      http.get(`${API_BASE}/pos-practice/history`, () =>
        HttpResponse.json({ success: true, data: [], error: null }),
      ),
      http.get(`${API_BASE}/pos-practice/attempts/in-progress`, () =>
        HttpResponse.json({ success: true, data: [], error: null }),
      ),
      http.post(`${API_BASE}/pos-practice/attempts/start`, () =>
        HttpResponse.json(
          {
            success: true,
            data: {
              attemptId: 77,
              mode: 'standard',
              status: 'in_progress',
              totalQuestions: 1,
              startedAt: '2026-12-20T09:00:00Z',
              questions: [
                {
                  questionId: 1,
                  questionCode: 'POS-001',
                  wordFamilyId: 1,
                  rootWord: 'predict',
                  coreMeaningVi: 'dự đoán',
                  topicId: 9,
                  topicName: 'Academic & Education',
                  topicNameVi: 'Học thuật & Giáo dục',
                  cefrLevel: 'A2',
                  sentenceTemplate: 'The bureau made an accurate _____ .',
                  grammarClueTag: 'det_adj_NOUN',
                  requiresPosLabel: false,
                  capitalizeOptions: false,
                  options: [
                    { label: 'A', formId: 101, displayText: 'prediction', word: 'prediction', partOfSpeech: null, sourceType: 'oxford_3000', sourceTag: 'OX B1' },
                  ],
                },
              ],
            },
            error: null,
          },
          { status: 201 },
        ),
      ),
    );

    const user = userEvent.setup();
    renderPosClozeApp('/review/pos-cloze');

    await user.click(await screen.findByRole('button', { name: /Bắt đầu luyện/i }));
    expect(await screen.findByRole('heading', { name: /Chọn từ còn khuyết vào chỗ trống/i })).toBeInTheDocument();

    // Clicking X opens sad-cat confirmation dialog instead of leaving immediately
    await user.click(screen.getByRole('button', { name: /Đóng bài tập và lưu tiến độ/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Bạn muốn rời khỏi phiên ôn tập/i)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Mèo Mochi buồn/i })).toBeInTheDocument();

    // Clicking "Ở lại luyện tiếp" keeps learner in session
    await user.click(screen.getByRole('button', { name: /Ở lại luyện tiếp/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Chọn từ còn khuyết vào chỗ trống/i })).toBeInTheDocument();

    // Clicking X then "Lưu tạm & Thoát" returns to Hub
    await user.click(screen.getByRole('button', { name: /Đóng bài tập và lưu tiến độ/i }));
    await user.click(await screen.findByRole('button', { name: /Lưu tạm & Thoát/i }));
    expect(await screen.findByRole('heading', { name: /Luyện Điền Từ Loại/i })).toBeInTheDocument();
  });

  it('US2-AS7: pre-checks matching count for filter combination on Hub, disables Start when 0, and resets filters cleanly', async () => {
    window.sessionStorage.clear();
    let startCalled = false;
    server.use(
      http.get(`${API_BASE}/pos-practice/filters`, () =>
        HttpResponse.json({
          success: true,
          data: {
            totalQuestions: 5,
            homographQuestions: 2,
            sentenceInitialQuestions: 0,
            topics: [
              {
                topicId: 9,
                code: 'academic_education',
                name: 'Academic & Education',
                nameVi: 'Học thuật & Giáo dục chuyên sâu',
                questionCount: 5,
              },
            ],
            levels: [
              { level: 'A1', count: 1 },
              { level: 'B1', count: 4 },
            ],
            partsOfSpeech: [
              { partOfSpeech: 'n.', count: 3 },
              { partOfSpeech: 'adv.', count: 2 },
            ],
            combinations: [
              { topicId: 9, cefrLevel: 'B1', targetPos: 'n.', requiresPosLabel: false, count: 3 },
              { topicId: 9, cefrLevel: 'B1', targetPos: 'adv.', requiresPosLabel: true, count: 1 },
              { topicId: 9, cefrLevel: 'A1', targetPos: 'adv.', requiresPosLabel: true, count: 1 },
            ],
          },
          error: null,
        }),
      ),
      http.get(`${API_BASE}/pos-practice/confusion-matrix`, () =>
        HttpResponse.json({
          success: true,
          data: {
            totalAnswered: 0,
            totalCorrect: 0,
            overallAccuracyPercentage: 0,
            matrix: {
              'n.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
              'v.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
              'adj.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
              'adv.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
            },
            accuracyByPos: [],
            topConfusedPairs: [],
            weakGrammarClues: [],
          },
          error: null,
        }),
      ),
      http.get(`${API_BASE}/pos-practice/history`, () =>
        HttpResponse.json({ success: true, data: [], error: null }),
      ),
      http.get(`${API_BASE}/pos-practice/attempts/in-progress`, () =>
        HttpResponse.json({ success: true, data: [], error: null }),
      ),
      http.post(`${API_BASE}/pos-practice/attempts/start`, () => {
        startCalled = true;
        return HttpResponse.json({ success: false, data: null, error: { code: 'POS_QUESTIONS_NOT_FOUND', message: 'Not found' } }, { status: 404 });
      }),
    );

    const user = userEvent.setup();
    renderPosClozeApp('/review/pos-cloze');

    // Initial state: 5 matching questions (< default questionCount 10) -> Start button reflects actual 5 questions
    const startBtn = await screen.findByRole('button', { name: /Bắt đầu luyện \(5 câu\)/i });
    expect(startBtn).toBeEnabled();

    // Pick empty combination: POS = n. + Level = A1 (0 matching questions)
    await user.click(screen.getByRole('button', { name: /Danh từ \(n\.\)/i }));
    await user.click(screen.getByRole('button', { name: /^A1$/i }));

    // Start button must be disabled and warning shown without hitting /attempts/start 404
    const disabledStartBtn = await screen.findByRole('button', { name: /Không có câu phù hợp/i });
    expect(disabledStartBtn).toBeDisabled();
    expect(screen.getByText(/Không có câu hỏi nào khớp tổ hợp bộ lọc/i)).toBeInTheDocument();
    expect(startCalled).toBe(false);

    // Click "Đặt lại bộ lọc" -> restores matching count to 5 and re-enables Start button
    await user.click(screen.getByRole('button', { name: /Đặt lại bộ lọc/i }));
    expect(await screen.findByRole('button', { name: /Bắt đầu luyện \(5 câu\)/i })).toBeEnabled();
  });

  it('intercepts sidebar navigation to another section during active POS session and asks exit confirmation before navigating', async () => {
    window.sessionStorage.clear();
    server.use(
      http.get(`${API_BASE}/pos-practice/filters`, () =>
        HttpResponse.json({
          success: true,
          data: {
            totalQuestions: 254,
            homographQuestions: 84,
            sentenceInitialQuestions: 5,
            topics: [],
            levels: [{ level: 'B1', count: 76 }],
            partsOfSpeech: [{ partOfSpeech: 'n.', count: 59 }],
          },
          error: null,
        }),
      ),
      http.get(`${API_BASE}/pos-practice/confusion-matrix`, () =>
        HttpResponse.json({
          success: true,
          data: {
            totalAnswered: 0,
            totalCorrect: 0,
            overallAccuracyPercentage: 0,
            matrix: {
              'n.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
              'v.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
              'adj.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
              'adv.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
            },
            accuracyByPos: [],
            topConfusedPairs: [],
            weakGrammarClues: [],
          },
          error: null,
        }),
      ),
      http.get(`${API_BASE}/pos-practice/history`, () =>
        HttpResponse.json({ success: true, data: [], error: null }),
      ),
      http.get(`${API_BASE}/pos-practice/attempts/in-progress`, () =>
        HttpResponse.json({ success: true, data: [], error: null }),
      ),
      http.post(`${API_BASE}/pos-practice/attempts/start`, () =>
        HttpResponse.json(
          {
            success: true,
            data: {
              attemptId: 88,
              mode: 'standard',
              status: 'in_progress',
              totalQuestions: 1,
              startedAt: '2026-12-20T09:00:00Z',
              questions: [
                {
                  questionId: 1,
                  questionCode: 'POS-001',
                  wordFamilyId: 1,
                  rootWord: 'predict',
                  coreMeaningVi: 'dự đoán',
                  topicId: 9,
                  topicName: 'Academic & Education',
                  topicNameVi: 'Học thuật & Giáo dục',
                  cefrLevel: 'A2',
                  sentenceTemplate: 'The bureau made an accurate _____ .',
                  grammarClueTag: 'det_adj_NOUN',
                  requiresPosLabel: false,
                  capitalizeOptions: false,
                  options: [
                    {
                      label: 'A',
                      formId: 101,
                      displayText: 'prediction',
                      word: 'prediction',
                      partOfSpeech: null,
                      sourceType: 'oxford_3000',
                      sourceTag: 'OX B1',
                    },
                  ],
                },
              ],
            },
            error: null,
          },
          { status: 201 },
        ),
      ),
    );

    const user = userEvent.setup();
    renderPosClozeApp('/review/pos-cloze');

    // Start an active session
    await user.click(await screen.findByRole('button', { name: /Bắt đầu luyện/i }));
    expect(
      await screen.findByRole('heading', { name: /Chọn từ còn khuyết vào chỗ trống/i }),
    ).toBeInTheDocument();

    // Click another sidebar menu item ("Khóa học") -> must intercept & open exit confirmation dialog
    await user.click(screen.getAllByRole('link', { name: /Khóa học/i })[0]);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Bạn muốn rời khỏi phiên ôn tập/i)).toBeInTheDocument();

    // Staying keeps user on the active POS practice session
    await user.click(screen.getByRole('button', { name: /Ở lại luyện tiếp/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Chọn từ còn khuyết vào chỗ trống/i }),
    ).toBeInTheDocument();

    // Clicking "Ôn tập" in sidebar then confirming "Lưu tạm & Thoát" navigates cleanly to Review Center
    await user.click(screen.getByRole('link', { name: /^Ôn tập$/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Lưu tạm & Thoát/i }));
    expect(await screen.findByRole('heading', { name: /Trung tâm Ôn tập/i })).toBeInTheDocument();
  });
});
