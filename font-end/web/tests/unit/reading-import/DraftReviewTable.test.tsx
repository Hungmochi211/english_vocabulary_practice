import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DraftReviewTable } from '../../../src/features/reading-import/components/DraftReviewTable';
import type { ExtractReadingResponse } from '../../../src/features/reading-import/types/readingImport.types';

const MOCK_EXTRACTION: ExtractReadingResponse = {
  sourceType: 'image',
  originalFilename: 'passage1.jpg',
  suggestedTitle: 'IELTS Test 1 - Passage 2',
  warnings: ['Một vài chữ viết tay hơi mờ'],
  annotatedItems: [
    {
      word: 'mitigate',
      partOfSpeech: 'v.',
      topicId: 2,
      origin: 'annotated',
      userNote: 'giảm nhẹ',
      aiMeaningVi: 'làm giảm nhẹ rủi ro',
      phonetic: '/ˈmɪt.ɪ.ɡeɪt/',
      contextSentence: 'Policies mitigate climate risks.',
      oxfordVocabularyId: 501,
      audioUrl: 'https://cdn.example.com/mitigate.mp3',
      confidence: 0.61,
      lowConfidenceWarning: true,
      alreadyInLibrary: false,
    },
  ],
  suggestedItems: [
    {
      word: 'resilient',
      partOfSpeech: 'adj.',
      topicId: 2,
      origin: 'suggested',
      userNote: null,
      aiMeaningVi: 'kiên cường',
      phonetic: '/rɪˈzɪl.jənt/',
      contextSentence: 'Resilient cities recover quickly.',
      oxfordVocabularyId: null,
      audioUrl: null,
      confidence: 0.92,
      lowConfidenceWarning: false,
      alreadyInLibrary: false,
    },
  ],
};

describe('DraftReviewTable (US2)', () => {
  it('pre-selects annotated items, leaves suggested unchecked, highlights low-confidence, allows inline edit, and disables Save at 0 selected', () => {
    const onCancel = vi.fn();
    const onConfirmSave = vi.fn();

    render(
      <DraftReviewTable
        extraction={MOCK_EXTRACTION}
        saving={false}
        errorMessage={null}
        onCancel={onCancel}
        onConfirmSave={onConfirmSave}
      />,
    );

    // Annotated is selected by default -> count = 1
    expect(screen.getByText(/Đã chọn: 1 từ/)).toBeInTheDocument();
    expect(screen.getByTestId('low-conf-badge-mitigate')).toBeInTheDocument();

    // Edit user note inline
    const noteInput = screen.getByLabelText('Ghi chú của mitigate');
    fireEvent.change(noteInput, { target: { value: 'giảm nhẹ thiệt hại' } });

    // Uncheck mitigate -> count = 0 -> Save button disabled
    const checkbox = screen.getByLabelText('Chọn từ mitigate');
    fireEvent.click(checkbox);
    expect(screen.getByText(/Đã chọn: 0 từ/)).toBeInTheDocument();
    const saveBtn = screen.getByRole('button', { name: /Lưu vào thư viện/i });
    expect(saveBtn).toBeDisabled();

    // Re-check mitigate and also select resilient from suggested tab
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('tab', { name: /Từ gợi ý thêm/i }));
    const resilientCheckbox = screen.getByLabelText('Chọn từ resilient');
    expect(resilientCheckbox).not.toBeChecked();
    fireEvent.click(resilientCheckbox);

    expect(screen.getByText(/Đã chọn: 2 từ/)).toBeInTheDocument();
    fireEvent.click(saveBtn);

    expect(onConfirmSave).toHaveBeenCalledTimes(1);
    const [title, items] = onConfirmSave.mock.calls[0];
    expect(title).toBe('IELTS Test 1 - Passage 2');
    expect(items).toHaveLength(2);
    expect(items[0].userNote).toBe('giảm nhẹ thiệt hại');

    // Cancel discards draft
    fireEvent.click(screen.getByRole('button', { name: /Hủy/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
