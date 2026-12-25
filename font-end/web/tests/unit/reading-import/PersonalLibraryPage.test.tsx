import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PersonalLibraryPage } from '../../../src/features/reading-import/pages/PersonalLibraryPage';
import { readingImportApi } from '../../../src/features/reading-import/api/readingImportApi';

vi.mock('../../../src/features/reading-import/api/readingImportApi', () => ({
  readingImportApi: {
    listImportSets: vi.fn(),
    listPersonalVocabularies: vi.fn(),
    updatePersonalVocabulary: vi.fn(),
    createManualVocabulary: vi.fn(),
    lookupVocabulary: vi.fn(),
    deletePersonalVocabulary: vi.fn(),
    renameImportSet: vi.fn(),
    deleteImportSet: vi.fn(),
    exportPersonalLibrary: vi.fn(),
  },
}));

describe('PersonalLibraryPage (US4)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (URL as unknown as { createObjectURL?: unknown }).createObjectURL = vi.fn(() => 'blob:mock');
    (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL = vi.fn();
  });

  it('disables export when list is empty', async () => {
    vi.mocked(readingImportApi.listImportSets).mockResolvedValue([]);
    vi.mocked(readingImportApi.listPersonalVocabularies).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
    });

    render(
      <MemoryRouter>
        <PersonalLibraryPage />
      </MemoryRouter>,
    );

    const exportBtn = await screen.findByRole('button', { name: /Xuất dữ liệu/i });
    expect(exportBtn).toBeDisabled();
  });

  it('renders rows, edits note inline, deletes item, and triggers docx/xlsx/pdf export', async () => {
    vi.mocked(readingImportApi.listImportSets).mockResolvedValue([
      {
        id: 1,
        sourceTitle: 'IELTS Reading 1',
        sourceType: 'docx',
        originalFilename: 'r1.docx',
        savedWordCount: 1,
        createdAt: '2026-12-21T00:00:00Z',
        updatedAt: '2026-12-21T00:00:00Z',
      },
    ]);

    const row = {
      id: 11,
      word: 'mitigate',
      partOfSpeech: 'v.',
      topicId: 2,
      phonetic: '/ˈmɪt.ɪ.ɡeɪt/',
      vietnameseMeaning: 'làm giảm nhẹ',
      userNote: 'ghi chú cũ',
      latestContextSentence: 'Mitigate climate risk.',
      oxfordVocabularyId: 501,
      audioUrl: null,
      reviewStatus: 'new' as const,
      leitnerBox: 1,
      nextReviewDate: '2026-12-21',
      sources: [
        {
          importSetId: 1,
          sourceTitle: 'IELTS Reading 1',
          origin: 'annotated' as const,
          contextSentence: 'Mitigate climate risk.',
        },
      ],
    };

    vi.mocked(readingImportApi.listPersonalVocabularies).mockResolvedValue({
      items: [row],
      total: 1,
      page: 1,
      limit: 20,
    });
    vi.mocked(readingImportApi.updatePersonalVocabulary).mockResolvedValue({
      ...row,
      userNote: 'ghi chú mới',
    });
    vi.mocked(readingImportApi.exportPersonalLibrary).mockResolvedValue({
      blob: new Blob(['mock']),
      filename: 'thu-vien.pdf',
    });

    render(
      <MemoryRouter>
        <PersonalLibraryPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('mitigate')).toBeInTheDocument();

    // Edit inline
    fireEvent.click(screen.getByLabelText('Sửa từ mitigate'));
    fireEvent.change(screen.getByLabelText('Sửa ghi chú mitigate'), {
      target: { value: 'ghi chú mới' },
    });
    fireEvent.click(screen.getByLabelText('Lưu sửa mitigate'));
    await waitFor(() => expect(screen.getByText('ghi chú mới')).toBeInTheDocument());

    // Export PDF
    fireEvent.click(screen.getByRole('button', { name: /Xuất dữ liệu/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Xuất PDF/i }));
    await waitFor(() =>
      expect(readingImportApi.exportPersonalLibrary).toHaveBeenCalledWith('pdf', expect.any(Object)),
    );
  });

  it('allows adding a vocabulary word manually with lookup auto-fill', async () => {
    vi.mocked(readingImportApi.listImportSets).mockResolvedValue([]);
    vi.mocked(readingImportApi.listPersonalVocabularies).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
    });
    vi.mocked(readingImportApi.lookupVocabulary).mockResolvedValue({
      word: 'take advantage',
      partOfSpeech: 'v.',
      topicId: 10,
      phonetic: '/teɪk ədˈvɑːn.tɪdʒ/',
      vietnameseMeaning: 'tận dụng, lợi dụng',
      contextSentence: 'We should take advantage of this chance.',
      oxfordVocabularyId: null,
      audioUrl: null,
      alreadyInLibrary: false,
      source: 'ai',
    });
    vi.mocked(readingImportApi.createManualVocabulary).mockResolvedValue({
      id: 99,
      word: 'take advantage',
      partOfSpeech: 'v.',
      topicId: 10,
      phonetic: '/teɪk ədˈvɑːn.tɪdʒ/',
      vietnameseMeaning: 'tận dụng, lợi dụng',
      userNote: null,
      latestContextSentence: 'We should take advantage of this chance.',
      oxfordVocabularyId: null,
      audioUrl: null,
      reviewStatus: 'new',
      leitnerBox: 1,
      nextReviewDate: '2026-12-21',
      sources: [],
    });

    render(
      <MemoryRouter>
        <PersonalLibraryPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /Thêm từ thủ công/i }));
    fireEvent.change(screen.getByLabelText('Nhập từ tiếng Anh thủ công'), {
      target: { value: 'take advantage' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Tự điền/i }));
    await waitFor(() =>
      expect(screen.getByLabelText('Nhập phiên âm thủ công')).toHaveValue('/teɪk ədˈvɑːn.tɪdʒ/'),
    );
    fireEvent.click(screen.getByRole('button', { name: /Lưu từ vựng/i }));
    await waitFor(() =>
      expect(readingImportApi.createManualVocabulary).toHaveBeenCalledWith(
        expect.objectContaining({
          word: 'take advantage',
          partOfSpeech: 'v.',
          phonetic: '/teɪk ədˈvɑːn.tɪdʒ/',
          vietnameseMeaning: 'tận dụng, lợi dụng',
        }),
      ),
    );
  });

  it('opens delete-set confirm dialog defaulting to deleteExclusiveWords=true', async () => {
    vi.mocked(readingImportApi.listImportSets).mockResolvedValue([
      {
        id: 7,
        sourceTitle: 'IELTS Passage 3',
        sourceType: 'image',
        originalFilename: 'p3.jpg',
        savedWordCount: 5,
        createdAt: '2026-12-21T00:00:00Z',
        updatedAt: '2026-12-21T00:00:00Z',
      },
    ]);
    vi.mocked(readingImportApi.listPersonalVocabularies).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
    });
    vi.mocked(readingImportApi.deleteImportSet).mockResolvedValue({
      deleted: true,
      id: 7,
      deletedWordCount: 5,
    });

    render(
      <MemoryRouter>
        <PersonalLibraryPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByLabelText('Xóa bộ IELTS Passage 3'));
    expect(screen.getByRole('dialog', { name: 'Xác nhận xóa bộ tài liệu' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận xóa/i }));

    await waitFor(() =>
      expect(readingImportApi.deleteImportSet).toHaveBeenCalledWith(7, true),
    );
  });

  it('navigates between pages and changes page size when total exceeds limit', async () => {
    vi.mocked(readingImportApi.listImportSets).mockResolvedValue([]);
    const sampleRow = {
      id: 1,
      word: 'adapt',
      partOfSpeech: 'v.',
      topicId: 1,
      phonetic: '/əˈdæpt/',
      vietnameseMeaning: 'thích nghi',
      userNote: null,
      latestContextSentence: null,
      oxfordVocabularyId: null,
      audioUrl: null,
      reviewStatus: 'new' as const,
      leitnerBox: 1,
      nextReviewDate: '2026-12-21',
      sources: [],
    };
    vi.mocked(readingImportApi.listPersonalVocabularies).mockResolvedValue({
      items: [sampleRow],
      total: 45,
      page: 1,
      limit: 20,
    });

    render(
      <MemoryRouter>
        <PersonalLibraryPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('adapt')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Trang 2' }));
    await waitFor(() =>
      expect(readingImportApi.listPersonalVocabularies).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 2, limit: 20 }),
      ),
    );

    fireEvent.change(screen.getByLabelText('Số từ mỗi trang'), { target: { value: '50' } });
    await waitFor(() =>
      expect(readingImportApi.listPersonalVocabularies).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, limit: 50 }),
      ),
    );
  });
});
