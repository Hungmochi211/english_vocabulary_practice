import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { createAppQueryClient } from '@/app/queryClient';
import { AuthProvider } from '@/app/AuthProvider';
import { ToastProvider } from '@/components/common/CommonUi';
import {
  clearInteractiveLookupCache,
  InteractiveSentenceLookup,
} from '@/components/common/InteractiveSentenceLookup';
import { DictionaryPage } from '@/features/dictionary/DictionaryPage';
import { setStoredSession } from '@/services/api/httpClient';
import { API_BASE, mockLearnerUser } from '../mocks/handlers';
import { server } from '../mocks/server';

function renderWithProviders(ui: React.ReactElement, initialPath = '/') {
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
          <AuthProvider>{ui}</AuthProvider>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('006 - InteractiveSentenceLookup & AI-Extended Dictionary UI', () => {
  beforeEach(() => {
    clearInteractiveLookupCache();
  });

  it('resolves Oxford word instantly and caches second click without extra network call', async () => {
    const user = userEvent.setup();
    let callCount = 0;

    server.use(
      http.post(`${API_BASE}/dictionary/resolve-word`, async ({ request }) => {
        callCount += 1;
        const body = (await request.json()) as { word: string; hasBlank?: boolean };
        expect(body.hasBlank).toBe(true);
        return HttpResponse.json({
          success: true,
          data: {
            resolution: 'oxford_hit',
            surfaceWord: body.word,
            aliasFrom: null,
            skipReason: null,
            contextualNoteVi: null,
            cached: false,
            fallbackMode: false,
            entry: {
              id: 101,
              word: 'company',
              sourceType: 'oxford_3000',
              cefrLevel: 'A1',
              estimatedCefr: 'A1',
              partOfSpeech: 'n.',
              phonetic: '/ˈkʌmpəni/',
              vietnameseMeaning: 'công ty',
              exampleEn: 'She works for a big company.',
              exampleVi: 'Cô ấy làm việc cho một công ty lớn.',
              topicId: 10,
              topicName: 'Business & Workplace',
              topicNameVi: 'Kinh doanh & Môi trường làm việc',
              audioUrl: null,
              verificationStatus: null,
            },
            quota: null,
          },
          error: null,
        });
      }),
    );

    renderWithProviders(
      <InteractiveSentenceLookup
        text="The company made a _____ plan."
        sourceContextType="pos_cloze"
        hintTopicId={10}
        hasBlank
      />,
    );

    const companyBtn = screen.getByRole('button', { name: 'company' });
    await user.click(companyBtn);

    expect(await screen.findByText('Oxford 3000')).toBeInTheDocument();
    expect(screen.getByText('công ty')).toBeInTheDocument();
    expect(screen.getByText(/\/ˈkʌmpəni\/ · n\./)).toBeInTheDocument();
    expect(callCount).toBe(1);

    // Close and re-open -> client memory cache prevents duplicate POST
    await user.click(companyBtn);
    await user.click(companyBtn);
    expect(await screen.findByText('công ty')).toBeInTheDocument();
    expect(callCount).toBe(1);
  });

  it('auto-classifies new non-Oxford word via AI and shows created badge, C1 level, and retry on unavailable', async () => {
    const user = userEvent.setup();
    let attempt = 0;

    server.use(
      http.post(`${API_BASE}/dictionary/resolve-word`, async () => {
        attempt += 1;
        if (attempt === 1) {
          return HttpResponse.json({
            success: true,
            data: {
              resolution: 'ai_unavailable',
              surfaceWord: 'sustainability',
              aliasFrom: null,
              skipReason: null,
              contextualNoteVi: 'Trợ lý AI tạm thời bận.',
              cached: false,
              fallbackMode: true,
              entry: null,
              quota: null,
            },
            error: null,
          });
        }
        return HttpResponse.json({
          success: true,
          data: {
            resolution: 'created_by_ai',
            surfaceWord: 'sustainability',
            aliasFrom: null,
            skipReason: null,
            contextualNoteVi: 'Danh từ chỉ tính bền vững.',
            cached: false,
            fallbackMode: false,
            entry: {
              id: 55,
              word: 'sustainability',
              sourceType: 'ai_extension',
              cefrLevel: 'B2',
              estimatedCefr: 'C1',
              partOfSpeech: 'n.',
              phonetic: '/səˌsteɪnəˈbɪləti/',
              vietnameseMeaning: 'tính bền vững',
              exampleEn: 'Sustainability is vital for cities.',
              exampleVi: 'Tính bền vững rất thiết yếu cho các đô thị.',
              topicId: 11,
              topicName: 'Health & Environment',
              topicNameVi: 'Y tế & Môi trường sinh thái',
              audioUrl: null,
              verificationStatus: 'pending_review',
            },
            quota: {
              dailyUsed: 1,
              dailyLimit: 30,
              dailyRemaining: 29,
              minuteUsed: 1,
              minuteLimit: 5,
              resetAtUtc7: '2026-12-19T23:59:59+07:00',
            },
          },
          error: null,
        });
      }),
    );

    renderWithProviders(
      <InteractiveSentenceLookup
        text="Focusing on sustainability helps everyone."
        sourceContextType="ai_explanation"
        inline
      />,
    );

    await user.click(screen.getByRole('button', { name: 'sustainability' }));
    expect(await screen.findByText(/Trợ lý AI tạm thời bận/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Thử lại/i }));
    expect(await screen.findByText('Đã thêm vào Từ điển AI')).toBeInTheDocument();
    expect(screen.getByText('C1')).toBeInTheDocument();
    expect(screen.getByText('tính bền vững')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xem trong Từ điển/i })).toBeInTheDocument();
  });

  it('displays Mở rộng AI badge and source filter on DictionaryPage', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(`${API_BASE}/topics`, () =>
        HttpResponse.json({
          success: true,
          data: [{ id: 11, code: 'health_environment', name: 'Health & Environment', nameVi: 'Y tế & Môi trường' }],
          error: null,
        }),
      ),
      http.get(`${API_BASE}/vocabularies/search`, ({ request }) => {
        const url = new URL(request.url);
        const q = url.searchParams.get('q') ?? '';
        const items =
          q.toLowerCase().includes('sustainability') || url.searchParams.get('source') === 'ai_extension'
            ? [
                {
                  id: 55,
                  word: 'sustainability',
                  cefrLevel: 'B2',
                  estimatedCefr: 'C1',
                  partOfSpeech: 'n.',
                  phonetic: '/səˌsteɪnəˈbɪləti/',
                  vietnameseMeaning: 'tính bền vững',
                  exampleEn: 'Sustainability matters for our future.',
                  exampleVi: 'Tính bền vững quan trọng cho tương lai của chúng ta.',
                  topicId: 11,
                  topicName: 'Health & Environment',
                  audioUrl: null,
                  sourceType: 'ai_extension',
                  verificationStatus: 'pending_review',
                },
              ]
            : [];
        return HttpResponse.json({
          success: true,
          data: { items, page: 1, limit: 20, total: items.length, totalPages: 1 },
          error: null,
        });
      }),
    );

    renderWithProviders(<DictionaryPage />, '/dictionary?q=sustainability');

    expect((await screen.findAllByText('tính bền vững')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Mở rộng AI/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Chờ kiểm duyệt/i)).toBeInTheDocument();
    expect(user).toBeDefined();
  });
});
