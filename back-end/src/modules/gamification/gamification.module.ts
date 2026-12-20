import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { UserStreak } from './entities/user-streak.entity';
import { DailyStudyLog } from './entities/daily-study-log.entity';
import { StreakService } from './streak.service';
import { AdminReportsService } from './admin-reports.service';
import { StatsController, AdminStatsController } from './stats.controller';
import { StreakReminderCron, STREAK_REMINDER_QUEUE } from './streak-reminder.cron';
import { EmailQueueProcessor } from './email-queue.processor';
import { LearningModule } from '../learning/learning.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([UserStreak, DailyStudyLog]),
    BullModule.registerQueue({ name: STREAK_REMINDER_QUEUE }),
    LearningModule,
    AuditModule,
  ],
  controllers: [StatsController, AdminStatsController],
  providers: [StreakService, AdminReportsService, StreakReminderCron, EmailQueueProcessor],
  exports: [StreakService, StreakReminderCron],
})
export class GamificationModule {}
