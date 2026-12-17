import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../../../config/redis.config';
import { getAiConfig } from '../../../config/ai.config';
import { getTodayUtc7Date } from '../../../common/utils/timezone.util';

const UTC7_OFFSET_MS = 7 * 60 * 60 * 1000;

export interface AiQuotaStatusDto {
  dailyUsed: number;
  dailyLimit: number;
  dailyRemaining: number;
  minuteUsed: number;
  minuteLimit: number;
  resetAtUtc7: string;
}

@Injectable()
export class AiQuotaService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  private getMinuteBucketKey(userId: number, now: Date): string {
    const shifted = new Date(now.getTime() + UTC7_OFFSET_MS);
    const yyyy = shifted.getUTCFullYear();
    const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(shifted.getUTCDate()).padStart(2, '0');
    const hh = String(shifted.getUTCHours()).padStart(2, '0');
    const mi = String(shifted.getUTCMinutes()).padStart(2, '0');
    return `ai:rate:min:${userId}:${yyyy}${mm}${dd}${hh}${mi}`;
  }

  private getDailyQuotaKey(userId: number, now: Date): { key: string; dateStr: string } {
    const dateStr = getTodayUtc7Date(now);
    return {
      key: `ai:quota:day:${userId}:${dateStr}`,
      dateStr,
    };
  }

  private secondsUntilEndOfUtc7Day(now: Date): number {
    const shifted = new Date(now.getTime() + UTC7_OFFSET_MS);
    const endOfDayShiftedMs = Date.UTC(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate(),
      23,
      59,
      59,
      999,
    );
    const remainingMs = Math.max(1000, endOfDayShiftedMs - shifted.getTime());
    return Math.ceil(remainingMs / 1000) + 60;
  }

  async consumeMinuteLimit(userId: number, now: Date = new Date()): Promise<number> {
    const { minuteRateLimit } = getAiConfig();
    const key = this.getMinuteBucketKey(userId, now);
    const current = Number((await this.redis.get(key)) ?? '0');

    if (current >= minuteRateLimit) {
      const ttl = await this.redis.ttl(key);
      const retryAfterSeconds = ttl > 0 ? ttl : 60;
      throw new HttpException(
        {
          code: 'AI_RATE_LIMIT_EXCEEDED',
          message: `Bạn đã đạt giới hạn ${minuteRateLimit} lượt/phút để chống spam. Vui lòng thử lại sau ${retryAfterSeconds} giây.`,
          details: {
            window: 'minute',
            limit: minuteRateLimit,
            retryAfterSeconds,
          },
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const updated = await this.redis.incr(key);
    if (updated === 1) {
      await this.redis.expire(key, 65);
    }
    return updated;
  }

  async assertDailyQuotaAvailable(userId: number, now: Date = new Date()): Promise<void> {
    const { dailyQuotaLimit } = getAiConfig();
    const { key, dateStr } = this.getDailyQuotaKey(userId, now);
    const current = Number((await this.redis.get(key)) ?? '0');

    if (current >= dailyQuotaLimit) {
      const retryAfterSeconds = this.secondsUntilEndOfUtc7Day(now);
      throw new HttpException(
        {
          code: 'AI_DAILY_QUOTA_EXCEEDED',
          message: `Bạn đã dùng hết hạn mức ${dailyQuotaLimit} lượt gọi AI trong hôm nay (${dateStr}). Hạn mức sẽ tự động làm mới vào 00:00 ngày mai (giờ Việt Nam).`,
          details: {
            window: 'day',
            limit: dailyQuotaLimit,
            resetAtUtc7: `${dateStr}T23:59:59+07:00`,
            retryAfterSeconds,
          },
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  async consumeDailyQuota(userId: number, now: Date = new Date()): Promise<number> {
    await this.assertDailyQuotaAvailable(userId, now);
    const { key } = this.getDailyQuotaKey(userId, now);
    const updated = await this.redis.incr(key);
    if (updated === 1) {
      await this.redis.expire(key, this.secondsUntilEndOfUtc7Day(now));
    }
    return updated;
  }

  async getQuotaStatus(userId: number, now: Date = new Date()): Promise<AiQuotaStatusDto> {
    const { dailyQuotaLimit, minuteRateLimit } = getAiConfig();
    const minuteKey = this.getMinuteBucketKey(userId, now);
    const { key: dailyKey, dateStr } = this.getDailyQuotaKey(userId, now);

    const [minuteRaw, dailyRaw] = await Promise.all([
      this.redis.get(minuteKey),
      this.redis.get(dailyKey),
    ]);

    const minuteUsed = Number(minuteRaw ?? '0');
    const dailyUsed = Number(dailyRaw ?? '0');

    return {
      dailyUsed,
      dailyLimit: dailyQuotaLimit,
      dailyRemaining: Math.max(0, dailyQuotaLimit - dailyUsed),
      minuteUsed,
      minuteLimit: minuteRateLimit,
      resetAtUtc7: `${dateStr}T23:59:59+07:00`,
    };
  }
}
