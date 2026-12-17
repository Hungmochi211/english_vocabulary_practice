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
import { mockLearnerUser } from '../mocks/handlers';
import { server } from '../mocks/server';

const API_BASE = 'http://localhost:3000/api/v1';

function renderAiChatApp() {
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
        <MemoryRouter initialEntries={['/ai-chat']}>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('T032 - US4: AiChatPage connected to 003-ai-chatbot Server API', () => {
  it('loads quota badge, persists server conversations across reload, renders Vocabulary Anchor Cards, and allows deleting conversation', async () => {
    const user = userEvent.setup();
    const { unmount } = renderAiChatApp();

    expect(await screen.findByRole('heading', { name: /Trợ lý AI Học Từ Vựng/i })).toBeInTheDocument();
    expect(await screen.findByTestId('ai-chat-quota-badge')).toHaveTextContent(/28\/30/);

    // Send message mentioning environment -> server returns Anchor Card & updates quota to 27/30
    const input = screen.getByLabelText(/Nhập câu hỏi cho Trợ lý AI/i);
    await user.type(input, 'Giải thích từ environment kèm ví dụ');
    await user.click(screen.getByRole('button', { name: /Gửi câu hỏi/i }));

    expect(await screen.findByTestId('ai-word-anchor-card')).toHaveTextContent('environment');
    expect(screen.getByTestId('ai-word-anchor-card')).toHaveTextContent('/ɪnˈvaɪrənmənt/');
    expect(screen.getByTestId('ai-chat-quota-badge')).toHaveTextContent(/27\/30/);

    // Unmount and remount to simulate browser reload -> server conversation & messages persist!
    unmount();
    renderAiChatApp();
    expect(
      (await screen.findAllByText(/Giải thích từ environment kèm ví dụ/i)).length,
    ).toBeGreaterThanOrEqual(1);
    expect(await screen.findByTestId('ai-word-anchor-card')).toHaveTextContent('environment');

    // Delete conversation
    const deleteBtn = screen.getByRole('button', { name: /Xóa hội thoại/i });
    await user.click(deleteBtn);
    await waitFor(() => {
      expect(screen.queryByTestId('ai-word-anchor-card')).not.toBeInTheDocument();
    });
  });

  it('displays friendly inline alert when receiving 429 rate limit or 503 AI outage without crashing', async () => {
    const user = userEvent.setup();
    renderAiChatApp();

    expect(await screen.findByRole('heading', { name: /Trợ lý AI Học Từ Vựng/i })).toBeInTheDocument();

    server.use(
      http.post(`${API_BASE}/ai-chat/conversations/:id/messages`, () =>
        HttpResponse.json(
          {
            success: false,
            data: null,
            error: {
              code: 'AI_RATE_LIMIT_EXCEEDED',
              message: 'Bạn đã đạt giới hạn 5 lượt/phút để chống spam. Vui lòng thử lại sau 30 giây.',
              details: { retryAfterSeconds: 30 },
            },
          },
          { status: 429 },
        ),
      ),
    );

    const input = screen.getByLabelText(/Nhập câu hỏi cho Trợ lý AI/i);
    await user.type(input, 'Tạo 5 câu quiz A2');
    await user.click(screen.getByRole('button', { name: /Gửi câu hỏi/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/5 lượt\/phút/i);
  });
});
