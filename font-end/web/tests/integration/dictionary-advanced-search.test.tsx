import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { createAppQueryClient } from '@/app/queryClient';
import { AuthProvider } from '@/app/AuthProvider';
import { ToastProvider } from '@/components/common/CommonUi';
import { AppRoutes } from '@/app/router';
import { setStoredSession } from '@/services/api/httpClient';
import { mockLearnerUser } from '../mocks/handlers';
import { server } from '../mocks/server';

const API_BASE = 'http://localhost:3000/api/v1';

function renderDictionaryApp(initialPath = '/dictionary') {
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

describe('T016 - US1B: Dictionary Advanced Phonetic AI Search UX', () => {
  it('shows "Tìm kiếm nâng cao" tooltip on hover/focus of the special-colored icon button and runs ranked AI lookup on click', async () => {
    const user = userEvent.setup();
    renderDictionaryApp('/dictionary');

    expect(await screen.findByRole('heading', { name: /Từ điển Oxford 3000/i })).toBeInTheDocument();

    const advancedBtn = screen.getByTestId('advanced-search-trigger');
    expect(advancedBtn).toBeInTheDocument();

    // Hover shows tooltip "Tìm kiếm nâng cao"
    await user.hover(advancedBtn);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(/Tìm kiếm nâng cao/i);

    const searchBox = screen.getByLabelText(/Tìm kiếm từ điển/i);
    await user.type(searchBox, 'vi zít');
    await user.click(advancedBtn);

    // Ranked results appear with #1 visit (multi-POS v. & n.) above #2 rigid (out of Oxford 3000)
    const cards = await screen.findAllByTestId('phonetic-result-card');
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent('#1');
    expect(cards[0]).toHaveTextContent('visit');
    expect(cards[0]).toHaveTextContent('v.');
    expect(cards[0]).toHaveTextContent('n.');
    expect(cards[0]).toHaveTextContent('/ˈvɪzɪt/');
    expect(cards[1]).toHaveTextContent('#2');
    expect(cards[1]).toHaveTextContent('rigid');
    expect(cards[1]).toHaveTextContent(/Ngoài kho Oxford 3000/i);
  });

  it('does NOT auto-call AI during normal typing, shows the dropdown helper row on 0 results, and calls AI only when clicked', async () => {
    const user = userEvent.setup();
    const phoneticSpy = vi.fn();

    server.use(
      http.post(`${API_BASE}/ai-chat/phonetic-lookup`, async ({ request }) => {
        const body = (await request.json()) as { query?: string };
        phoneticSpy(body.query);
        return HttpResponse.json({
          success: true,
          data: {
            query: body.query ?? '',
            normalizedQuery: (body.query ?? '').toLowerCase(),
            matchStrategy: 'ai_phonetic',
            cached: true,
            quota: {
              dailyUsed: 2,
              dailyLimit: 30,
              dailyRemaining: 28,
              minuteUsed: 1,
              minuteLimit: 5,
              resetAtUtc7: '2026-12-15T23:59:59+07:00',
            },
            results: [
              {
                rank: 1,
                word: 'environment',
                inOxford3000: true,
                phoneticSimilarity: 'high',
                pronunciationHint: "Đọc /ɪnˈvaɪrənmənt/ — khớp gần nhất với 'in vai rờ mần'",
                entries: [
                  {
                    vocabularyId: 1,
                    partOfSpeech: 'n.',
                    cefrLevel: 'B1',
                    phonetic: '/ɪnˈvaɪrənmənt/',
                    audioUrl: null,
                    vietnameseMeaning: 'môi trường',
                    dbExample: {
                      en: 'Everyone should help protect the environment.',
                      vi: 'Mọi người đều nên góp phần bảo vệ môi trường.',
                    },
                    aiExamples: [],
                  },
                ],
              },
            ],
          },
          error: null,
        });
      }),
    );

    renderDictionaryApp('/dictionary');
    expect(await screen.findByRole('heading', { name: /Từ điển Oxford 3000/i })).toBeInTheDocument();

    const searchBox = screen.getByLabelText(/Tìm kiếm từ điển/i);
    await user.type(searchBox, 'in vai rờ mần');

    // Helper row automatically expands when normal search returns 0 results
    const helperRow = await screen.findByTestId('advanced-search-fallback-row');
    expect(helperRow).toHaveTextContent(/Tìm kiếm nâng cao/i);
    // AI MUST NOT have been called automatically while typing
    expect(phoneticSpy).not.toHaveBeenCalled();

    // Clicking the helper row triggers AI lookup
    await user.click(screen.getByRole('button', { name: /Thử Tìm kiếm nâng cao/i }));

    await waitFor(() => {
      expect(phoneticSpy).toHaveBeenCalledTimes(1);
    });
    expect(phoneticSpy).toHaveBeenCalledWith('in vai rờ mần');

    const cards = await screen.findAllByTestId('phonetic-result-card');
    expect(cards[0]).toHaveTextContent('#1');
    expect(cards[0]).toHaveTextContent('environment');
    expect(screen.getByText(/Tức thì \(Cache\)/i)).toBeInTheDocument();
  });

  it('displays friendly rate-limit / unavailable fallback without breaking normal search', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(`${API_BASE}/ai-chat/phonetic-lookup`, () =>
        HttpResponse.json(
          {
            success: false,
            data: null,
            error: {
              code: 'AI_RATE_LIMIT_EXCEEDED',
              message: 'Bạn đã đạt giới hạn 5 lượt/phút để chống spam. Vui lòng thử lại sau 45 giây.',
              details: { retryAfterSeconds: 45 },
            },
          },
          { status: 429 },
        ),
      ),
    );

    renderDictionaryApp('/dictionary');
    const searchBox = await screen.findByLabelText(/Tìm kiếm từ điển/i);
    await user.type(searchBox, 'vi zít');
    await user.click(screen.getByTestId('advanced-search-trigger'));

    expect(
      await screen.findByText(/Bạn đã đạt giới hạn 5 lượt\/phút/i),
    ).toBeInTheDocument();

    // Returning to normal search works seamlessly
    await user.click(screen.getByRole('button', { name: /Quay lại tìm kiếm thường/i }));
    await user.clear(searchBox);
    await user.type(searchBox, 'moi truong');
    expect(await screen.findByRole('heading', { name: /^environment$/i })).toBeInTheDocument();
  });
});
