import { Controller, Get, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { StreakService } from './streak.service';
import { AdminReportsService } from './admin-reports.service';
import { LeaderboardQueryDto } from './dto/leaderboard-query.dto';
import { AdminAnalyticsQueryDto, AdminExportQueryDto } from './dto/admin-report.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import {
  CurrentUser,
  AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';

@ApiTags('Stats')
@ApiBearerAuth()
@Controller('stats')
@UseGuards(JwtAuthGuard)
export class StatsController {
  constructor(private readonly streakService: StreakService) {}

  @Get('overview')
  async getOverview(@CurrentUser() user: AuthenticatedUser) {
    return this.streakService.getOverviewStats(user.id);
  }

  @Get('leaderboard')
  async getWeeklyLeaderboard(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: LeaderboardQueryDto,
  ) {
    return this.streakService.getWeeklyLeaderboard(user.id, query.limit ?? 20);
  }
}

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminStatsController {
  constructor(
    private readonly streakService: StreakService,
    private readonly adminReportsService: AdminReportsService,
  ) {}

  @Get('stats')
  async getAdminStats() {
    return this.streakService.getAdminStats();
  }

  @Get('reports/analytics')
  async getAdminAnalytics(@Query() query: AdminAnalyticsQueryDto) {
    return this.adminReportsService.getAnalytics(query);
  }

  @Get('reports/export')
  async exportAdminReport(
    @CurrentUser() admin: AuthenticatedUser,
    @Query() query: AdminExportQueryDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { buffer, filename, contentType } = await this.adminReportsService.exportReport(
      admin.id,
      query,
      req.ip,
    );
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  }
}
