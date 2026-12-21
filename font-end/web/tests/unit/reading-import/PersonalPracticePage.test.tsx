import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  computePracticeOutcome,
  PersonalPracticePage,
} from '../../../src/features/reading-import/pages/PersonalPracticePage';
import { readingImportApi } from '../../../src/features/reading-import/api/readingImportApi';

vi.mock('../../../src/features/reading-import/api/readingImportApi', () => ({
  readingImportApi: {
    createPracticeSession: vi.fn(),
    submitPracticeAnswer: vi.fn(),
  },
}));

describe('PersonalPracticePage (US3 - 2-step gate & >= 80% pass rule)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('computes outcome excluding skipped deleted words and handles 0 valid items safely', () => {
    expect(
      computePracticeOutcome([
        { vocabId: 1, skipped: false, countsAsCorrect: true },
        { vocabId: 2, skipped: false, countsAsCorrect: true },
        { vocabId: 3, skipped: false, countsAsCorrect: true },
        { vocabId: 4, skipped: false, countsAsCorrect: true },
        { vocabId: 5, skipped: false, countsAsCorrect: false },
        { vocabId: 6, skipped: true, countsAsCorrect: false },
      ]),
    ).toMatchObject({ effectiveTotal: 5, passedCount: 4, scorePercent: 80, status: 'passed' });

    expect(
      computePracticeOutcome([{ vocabId: 1, skipped: true, countsAsCorrect: false }]),
    ).toMatchObject({ effectiveTotal: 0, scorePercent: null, status: 'no_valid_items' });
  });

  it('keeps Application stage locked until 100% of flashcards are viewed, then grades and shows summary', async () => {
    vi.mocked(readingImportApi.createPracticeSession).mockResolvedValue({
      passingThresholdPercent: 80,
      flashcards: [
        {
          userReadingVocabId: 1,
          word: 'mitigate',
          partOfSpeech: 'v.',
          phonetic: '/ˈmɪt.ɪ.ɡeɪt/',
          vietnameseMeaning: 'làm giảm nhẹ',
          userNote: 'note 1',
          contextSentence: 'Mitigate risks.',
          audioUrl: null,
        },
        {
          userReadingVocabId: 2,
          word: 'resilient',
          partOfSpeech: 'adj.',
          phonetic: '/rɪˈzɪl.jənt/',
          vietnameseMeaning: 'kiên cường',
          userNote: null,
          contextSentence: 'Resilient cities.',
          audioUrl: null,
        },
      ],
      questions: [
        {
          userReadingVocabId: 1,
          exerciseType: 'typing',
          prompt: 'làm giảm nhẹ',
          partOfSpeech: 'v.',
          phonetic: '/ˈmɪt.ɪ.ɡeɪt/',
          contextSentence: 'Mitigate risks.',
          audioUrl: null,
        },
        {
          userReadingVocabId: 2,
          exerciseType: 'typing',
          prompt: 'kiên cường',
          partOfSpeech: 'adj.',
          phonetic: '/rɪˈzɪl.jənt/',
          contextSentence: 'Resilient cities.',
          audioUrl: null,
        },
      ],
    });

    vi.mocked(readingImportApi.submitPracticeAnswer)
      .mockResolvedValueOnce({
        skipped: false,
        skipReason: null,
        evaluation: 'near_match',
        countsAsCorrect: true,
        feedbackMessage: 'Gần đúng! Mặt chữ chuẩn là: mitigate',
        sm2: { easinessFactor: 2.36, repetitions: 1, intervalDays: 1, leitnerBox: 2, nextReviewDate: '2026-12-22' },
      })
      .mockResolvedValueOnce({
        skipped: true,
        skipReason: 'word_deleted',
        evaluation: null,
        countsAsCorrect: false,
        feedbackMessage: 'Từ này đã bị xóa khỏi thư viện nên câu hỏi được bỏ qua an toàn.',
        sm2: null,
      });

    render(
      <MemoryRouter initialEntries={['/personal-library/practice?setId=5&chunk=1']}>
        <PersonalPracticePage />
      </MemoryRouter>,
    );

    const startBtn = await screen.findByTestId('start-practice-btn');
    // Locked before viewing 100% flashcards
    expect(startBtn).toBeDisabled();

    // Flip card 1 via Space key
    fireEvent.keyDown(screen.getByTestId('flashcard-card'), { key: ' ' });
    expect(screen.getByText('làm giảm nhẹ')).toBeInTheDocument();
    expect(startBtn).toBeDisabled(); // still 1/2 viewed

    // Move to card 2 and flip
    fireEvent.click(screen.getByRole('button', { name: 'Thẻ tiếp theo' }));
    fireEvent.click(screen.getByTestId('flashcard-card'));

    // Now 2/2 viewed -> Application stage unlocked!
    expect(startBtn).not.toBeDisabled();
    fireEvent.click(startBtn);

    // Answer Q1 (near_match -> countsAsCorrect: true)
    fireEvent.change(screen.getByLabelText('Nhập câu trả lời'), { target: { value: 'mitgiate' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra' }));
    await waitFor(() => expect(screen.getByText(/Gần đúng/i)).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Câu tiếp theo' }));

    // Answer Q2 (deleted mid-session -> skipped, excluded from denominator)
    fireEvent.change(screen.getByLabelText('Nhập câu trả lời'), { target: { value: 'resilient' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra' }));
    await waitFor(() => expect(screen.getByText(/bỏ qua an toàn/i)).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Xem kết quả bài học' }));

    // 1/1 valid = 100% >= 80% -> Passed!
    expect(screen.getByText(/Đạt bài học \(100%\)/i)).toBeInTheDocument();
  });
});
