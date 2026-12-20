import { describe, expect, it } from 'vitest';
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
import { API_BASE, mockLearnerUser, setMockDueEmpty } from '../mocks/handlers';
import { server } from '../mocks/server';

function renderReviewApp(initialPath = '/review') {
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

describe('T030 - US3: Review Center, 5 Leitner Boxes, 4 Modes & Grading Parity', () => {
  it('renders 5 Leitner boxes, due count, and grades near_match, phonetic_match, and short-word incorrect accurately', async () => {
    server.use(
      http.post(`${API_BASE}/learning/quizzes/:attemptId/check-answer`, async ({ request }) => {
        const body = (await request.json()) as { vocabularyId: number; userAnswer: string | null };
        const map: Record<number, { word: string; status: 'exact' | 'near_match' | 'phonetic_match' | 'incorrect'; score: 1 | 0.5 | 0 }> = {
          1: { word: 'peaceful', status: 'near_match', score: 0.5 },
          2: { word: 'phone', status: 'phonetic_match', score: 0.5 },
          3: { word: 'go', status: 'incorrect', score: 0 },
        };
        const hit = map[body.vocabularyId] ?? { word: 'peaceful', status: 'exact', score: 1 };
        return HttpResponse.json({
          success: true,
          data: {
            vocabularyId: body.vocabularyId,
            correctAnswer: hit.word,
            gradingStatus: hit.status,
            score: hit.score,
            feedbackMessage: hit.status === 'exact' ? 'Chính xác!' : `Đáp án chuẩn: ${hit.word}`,
          },
          error: null,
        });
      }),
    );

    const user = userEvent.setup();
    renderReviewApp('/review');

    expect(await screen.findByRole('heading', { name: /Trung tâm Ôn tập/i })).toBeInTheDocument();
    expect(await screen.findByText(/^3 từ đến hạn$/i)).toBeInTheDocument();
    expect(screen.getByText(/^Hộp 1$/i)).toBeInTheDocument();
    expect(screen.getByText(/^Hộp 5$/i)).toBeInTheDocument();

    // Select Typing mode and start official SM-2 session
    await user.click(screen.getByRole('button', { name: /Gõ từ/i }));
    await user.click(screen.getByRole('button', { name: /Bắt đầu ôn tập/i }));

    // Q1: peaceful -> paeceful (near_match)
    const input1 = await screen.findByLabelText(/Nhập từ tiếng Anh/i);
    await user.type(input1, 'paeceful');
    await user.click(screen.getByRole('button', { name: /Kiểm tra đáp án/i }));
    await user.click(await screen.findByRole('button', { name: /Tiếp tục/i }));

    // Q2: phone -> fone (phonetic_match)
    const input2 = await screen.findByLabelText(/Nhập từ tiếng Anh/i);
    await user.type(input2, 'fone');
    await user.click(screen.getByRole('button', { name: /Kiểm tra đáp án/i }));
    await user.click(await screen.findByRole('button', { name: /Tiếp tục/i }));

    // Q3: go -> do (short word < 3 chars -> MUST be incorrect, NOT near_match!)
    const input3 = await screen.findByLabelText(/Nhập từ tiếng Anh/i);
    await user.type(input3, 'do');
    await user.click(screen.getByRole('button', { name: /Kiểm tra đáp án/i }));
    await user.click(await screen.findByRole('button', { name: /^Nộp bài$/i }));

    // Verify all 3 graded labels appear on summary screen
    expect(await screen.findByText(/Tổng kết phiên ôn tập/i)).toBeInTheDocument();
    expect(screen.getByText('Gần đúng')).toBeInTheDocument();
    expect(screen.getByText('Đúng âm sai chữ')).toBeInTheDocument();
    expect(screen.getByText('Chưa chính xác')).toBeInTheDocument();

    // Verify Topbar XP updated (2450 + XP earned > 2450)
    await waitFor(() => {
      expect(screen.getByTestId('topbar-xp').textContent).not.toBe('2,450');
    });
  });

  it('supports Mixed Quiz with keyboard shortcuts (1-4 & Enter) and completes submission', async () => {
    server.use(
      http.post(`${API_BASE}/learning/quizzes/:attemptId/check-answer`, async ({ request }) => {
        const body = (await request.json()) as { vocabularyId: number };
        return HttpResponse.json({
          success: true,
          data: {
            vocabularyId: body.vocabularyId,
            correctAnswer: 'test',
            gradingStatus: 'exact',
            score: 1,
            feedbackMessage: 'Chính xác!',
          },
          error: null,
        });
      }),
    );

    const user = userEvent.setup();
    renderReviewApp('/review');

    expect(await screen.findByRole('button', { name: /Bài kiểm tra tổng hợp/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Bài kiểm tra tổng hợp/i }));

    // Q1 is multiple_choice: press key '1' to select first option, then Check -> Continue
    expect(await screen.findByText(/Câu 1/i)).toBeInTheDocument();
    await user.keyboard('1');
    await user.click(screen.getByRole('button', { name: /Kiểm tra đáp án/i }));
    await user.click(await screen.findByRole('button', { name: /Tiếp tục/i }));

    // Answer remaining questions quickly
    for (let i = 1; i < 5; i += 1) {
      const input = screen.queryByLabelText(/Nhập từ tiếng Anh/i);
      if (input) {
        await user.type(input, 'test');
      } else {
        await user.keyboard('1');
      }
      await user.click(screen.getByRole('button', { name: /Kiểm tra đáp án/i }));
      const nextBtn = await screen.findByRole('button', { name: /Tiếp tục|Nộp bài/i });
      await user.click(nextBtn);
    }

    expect(await screen.findByText(/Tổng kết phiên ôn tập/i)).toBeInTheDocument();
  });

  it('handles 409 ATTEMPT_ALREADY_SUBMITTED gracefully without crashing', async () => {
    server.use(
      http.post(`${API_BASE}/learning/quizzes/:attemptId/check-answer`, async ({ request }) => {
        const body = (await request.json()) as { vocabularyId: number };
        return HttpResponse.json({
          success: true,
          data: {
            vocabularyId: body.vocabularyId,
            correctAnswer: 'peaceful',
            gradingStatus: 'exact',
            score: 1,
            feedbackMessage: 'Chính xác!',
          },
          error: null,
        });
      }),
      http.post(`${API_BASE}/learning/quizzes/:attemptId/submit`, () =>
        HttpResponse.json(
          {
            success: false,
            data: null,
            error: {
              code: 'ATTEMPT_ALREADY_SUBMITTED',
              message: 'Phiên làm bài này đã được nộp và chấm điểm trước đó.',
              details: null,
            },
          },
          { status: 409 },
        ),
      ),
    );

    const user = userEvent.setup();
    renderReviewApp('/review');

    await user.click(await screen.findByRole('button', { name: /Gõ từ/i }));
    await user.click(screen.getByRole('button', { name: /Bắt đầu ôn tập/i }));

    for (let i = 0; i < 3; i += 1) {
      const input = await screen.findByLabelText(/Nhập từ tiếng Anh/i);
      await user.type(input, 'peaceful');
      await user.click(screen.getByRole('button', { name: /Kiểm tra đáp án/i }));
      await user.click(await screen.findByRole('button', { name: i < 2 ? /Tiếp tục/i : /^Nộp bài$/i }));
    }

    expect(await screen.findByText(/đã được nộp và chấm điểm trước đó/i)).toBeInTheDocument();
  });

  it('shows friendly empty due reviews state with CTAs to Courses and Dictionary', async () => {
    setMockDueEmpty();
    renderReviewApp('/review');

    expect(await screen.findByText(/Hôm nay bạn không còn từ nào cần ôn tập/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Học bài mới/i })).toHaveAttribute('href', '/courses');
    expect(screen.getByRole('link', { name: /Tra từ Oxford 3000/i })).toHaveAttribute('href', '/dictionary');
  });
});
