import { HttpException, HttpStatus } from '@nestjs/common';
import { AiQuotaService } from '../../src/modules/ai-chat/services/ai-quota.service';

class InMemoryRedisStub {
  private store = new Map<string, { value: number; ttl: number }>();

  async get(key: string): Promise<string | null> {
    const entry = this.store.get(key);
    return entry ? String(entry.value) : null;
  }

  async incr(key: string): Promise<number> {
    const entry = this.store.get(key);
    const next = (entry?.value ?? 0) + 1;
    this.store.set(key, { value: next, ttl: entry?.ttl ?? -1 });
    return next;
  }

  async expire(key: string, seconds: number): Promise<number> {
    const entry = this.store.get(key);
    if (!entry) return 0;
    entry.ttl = seconds;
    return 1;
  }

  async ttl(key: string): Promise<number> {
    return this.store.get(key)?.ttl ?? -2;
  }

  clear(): void {
    this.store.clear();
  }
}

describe('AiQuotaService Unit Tests (T007 — FR-006)', () => {
  let redis: InMemoryRedisStub;
  let service: AiQuotaService;

  beforeEach(() => {
    redis = new InMemoryRedisStub();
    service = new AiQuotaService(redis as any);
    process.env.AI_DAILY_QUOTA_LIMIT = '30';
    process.env.AI_MINUTE_RATE_LIMIT = '5';
  });

  it('Enforces 5 requests/minute anti-spam limit for ALL AI requests (including cache hits)', async () => {
    const fixedNow = new Date('2026-12-15T04:10:15.000Z'); // 11:10:15 UTC+7

    for (let i = 1; i <= 5; i++) {
      await service.consumeMinuteLimit(101, fixedNow);
    }

    await expect(service.consumeMinuteLimit(101, fixedNow)).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
    });

    try {
      await service.consumeMinuteLimit(101, fixedNow);
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      const response = (err as HttpException).getResponse() as Record<string, any>;
      expect(response.code).toBe('AI_RATE_LIMIT_EXCEEDED');
      expect(response.details.retryAfterSeconds).toBeGreaterThan(0);
    }
  });

  it('Does NOT decrement daily 30-call quota on Redis cache hits, only on Cache MISS', async () => {
    const fixedNow = new Date('2026-12-15T04:10:15.000Z');

    // Simulate cache hit: only minute window checked, daily NOT consumed
    await service.consumeMinuteLimit(202, fixedNow);
    const statusAfterCacheHit = await service.getQuotaStatus(202, fixedNow);
    expect(statusAfterCacheHit.dailyUsed).toBe(0);
    expect(statusAfterCacheHit.dailyRemaining).toBe(30);
    expect(statusAfterCacheHit.minuteUsed).toBe(1);
    expect(statusAfterCacheHit.minuteLimit).toBe(5);

    // Simulate Cache MISS: consumes daily quota
    await service.consumeDailyQuota(202, fixedNow);
    const statusAfterMiss = await service.getQuotaStatus(202, fixedNow);
    expect(statusAfterMiss.dailyUsed).toBe(1);
    expect(statusAfterMiss.dailyRemaining).toBe(29);
  });

  it('Blocks when daily 30-call quota (UTC+7) is exhausted and resets at UTC+7 day boundary', async () => {
    const lateUtcDay = new Date('2026-12-15T16:50:00.000Z'); // 23:50 UTC+7 (2026-12-15)
    const nextUtc7Day = new Date('2026-12-15T17:05:00.000Z'); // 00:05 UTC+7 (2026-12-16)

    for (let i = 1; i <= 30; i++) {
      await service.consumeDailyQuota(303, lateUtcDay);
    }

    await expect(service.assertDailyQuotaAvailable(303, lateUtcDay)).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
    });

    // After midnight UTC+7, quota resets cleanly
    await expect(service.assertDailyQuotaAvailable(303, nextUtc7Day)).resolves.toBeUndefined();
    const statusNextDay = await service.getQuotaStatus(303, nextUtc7Day);
    expect(statusNextDay.dailyUsed).toBe(0);
    expect(statusNextDay.dailyRemaining).toBe(30);
    expect(statusNextDay.resetAtUtc7).toBe('2026-12-16T23:59:59+07:00');
  });
});
