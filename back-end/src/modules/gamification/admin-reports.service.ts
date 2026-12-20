import { BadRequestException, Injectable } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  AdminAnalyticsQueryDto,
  AdminExportFormat,
  AdminExportQueryDto,
  AdminReportType,
} from './dto/admin-report.dto';

const FORMULA_INJECTION_REGEX = /^[=+\-@\t\r]/;

export function sanitizeExportCell(value: unknown): string | number {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'boolean') return value ? 'Có' : 'Không';
  const str = String(value);
  return FORMULA_INJECTION_REGEX.test(str) ? `'${str}` : str;
}

function csvEscape(value: unknown): string {
  const safe = String(sanitizeExportCell(value));
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function formatDateVn(date: Date): string {
  const vn = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return vn.toISOString().slice(0, 10);
}

@Injectable()
export class AdminReportsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  resolveDateRange(fromStr?: string, toStr?: string): { from: string; to: string } {
    const now = new Date();
    const defaultTo = formatDateVn(now);
    const defaultFromDate = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
    const defaultFrom = formatDateVn(defaultFromDate);

    const from = fromStr || defaultFrom;
    const to = toStr || defaultTo;

    const fromMs = Date.parse(`${from}T00:00:00Z`);
    const toMs = Date.parse(`${to}T00:00:00Z`);
    if (Number.isNaN(fromMs) || Number.isNaN(toMs)) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Ngày lọc không hợp lệ (định dạng chuẩn YYYY-MM-DD)',
        details: null,
      });
    }
    if (fromMs > toMs) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Ngày bắt đầu (from) không được lớn hơn ngày kết thúc (to)',
        details: null,
      });
    }
    const diffDays = Math.floor((toMs - fromMs) / (24 * 60 * 60 * 1000)) + 1;
    if (diffDays > 366) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Khoảng thời gian thống kê tối đa là 365 ngày',
        details: null,
      });
    }
    return { from, to };
  }

  private async queryDailyTrend(from: string, to: string) {
    return this.dataSource.query(
      `
      WITH days AS (
        SELECT generate_series($1::date, $2::date, INTERVAL '1 day')::date AS day
      ),
      new_users AS (
        SELECT (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, COUNT(*)::int AS cnt
        FROM users
        WHERE role = 'learner'
          AND (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1::date AND $2::date
        GROUP BY 1
      ),
      study AS (
        SELECT
          study_date AS day,
          COUNT(DISTINCT user_id)::int AS active_learners,
          COALESCE(SUM(words_learned), 0)::int AS words_learned,
          COALESCE(SUM(words_reviewed), 0)::int AS words_reviewed
        FROM daily_study_logs
        WHERE study_date BETWEEN $1::date AND $2::date
        GROUP BY 1
      ),
      attempts AS (
        SELECT
          (submitted_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
          COUNT(*)::int AS total_attempts,
          COUNT(*) FILTER (WHERE score_percentage >= 80)::int AS passed_attempts,
          COALESCE(ROUND(AVG(score_percentage), 1), 0)::float AS avg_score
        FROM quiz_attempts
        WHERE status = 'submitted'
          AND submitted_at IS NOT NULL
          AND (submitted_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1::date AND $2::date
        GROUP BY 1
      )
      SELECT
        to_char(d.day, 'YYYY-MM-DD') AS date,
        COALESCE(nu.cnt, 0)::int AS "newUsers",
        COALESCE(s.active_learners, 0)::int AS "activeLearners",
        COALESCE(s.words_learned, 0)::int AS "wordsLearned",
        COALESCE(s.words_reviewed, 0)::int AS "wordsReviewed",
        COALESCE(a.total_attempts, 0)::int AS "totalAttempts",
        COALESCE(a.passed_attempts, 0)::int AS "passedAttempts",
        COALESCE(a.avg_score, 0)::float AS "avgScore"
      FROM days d
      LEFT JOIN new_users nu ON nu.day = d.day
      LEFT JOIN study s ON s.day = d.day
      LEFT JOIN attempts a ON a.day = d.day
      ORDER BY d.day ASC;
      `,
      [from, to],
    );
  }

  private async queryLearnersReport(limit?: number) {
    const limitClause = limit ? `LIMIT ${Number(limit)}` : '';
    return this.dataSource.query(`
      SELECT
        u.id,
        u.email,
        u.full_name AS "fullName",
        u.target_level AS "targetLevel",
        u.is_active AS "isActive",
        to_char(u.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS "joinedDate",
        COALESCE(st.current_streak, 0)::int AS "currentStreak",
        COALESCE(st.longest_streak, 0)::int AS "longestStreak",
        COALESCE(lp.completed_lessons, 0)::int AS "completedLessons",
        COALESCE(lp.avg_best_score, 0)::float AS "avgBestScore",
        COALESCE(sm2.total_words, 0)::int AS "learnedWords",
        COALESCE(sm2.box1, 0)::int AS "box1",
        COALESCE(sm2.box2, 0)::int AS "box2",
        COALESCE(sm2.box3, 0)::int AS "box3",
        COALESCE(sm2.box4, 0)::int AS "box4",
        COALESCE(sm2.box5, 0)::int AS "box5"
      FROM users u
      LEFT JOIN user_streaks st ON st.user_id = u.id
      LEFT JOIN (
        SELECT
          user_id,
          COUNT(*) FILTER (WHERE is_completed = TRUE)::int AS completed_lessons,
          ROUND(AVG(best_score), 1) AS avg_best_score
        FROM user_lesson_progress
        GROUP BY user_id
      ) lp ON lp.user_id = u.id
      LEFT JOIN (
        SELECT
          user_id,
          COUNT(*)::int AS total_words,
          COUNT(*) FILTER (WHERE leitner_box = 1)::int AS box1,
          COUNT(*) FILTER (WHERE leitner_box = 2)::int AS box2,
          COUNT(*) FILTER (WHERE leitner_box = 3)::int AS box3,
          COUNT(*) FILTER (WHERE leitner_box = 4)::int AS box4,
          COUNT(*) FILTER (WHERE leitner_box = 5)::int AS box5
        FROM user_sm2_reviews
        GROUP BY user_id
      ) sm2 ON sm2.user_id = u.id
      WHERE u.role = 'learner'
      ORDER BY COALESCE(sm2.total_words, 0) DESC, COALESCE(st.current_streak, 0) DESC, u.id ASC
      ${limitClause};
    `);
  }

  private async queryVocabularyBreakdown() {
    return this.dataSource.query(`
      SELECT
        v.cefr_level AS "cefrLevel",
        t.name_vi AS "topicName",
        COUNT(DISTINCT v.id)::int AS "vocabCount",
        COUNT(DISTINCT l.id)::int AS "lessonCount",
        COALESCE(SUM(DISTINCT 0), 0)::int AS "dummy"
      FROM vocabularies v
      INNER JOIN topics t ON t.id = v.topic_id
      LEFT JOIN lessons l ON l.topic_id = t.id AND l.cefr_level = v.cefr_level
      GROUP BY v.cefr_level, t.id, t.name_vi
      ORDER BY v.cefr_level ASC, t.id ASC;
    `);
  }

  private async queryHardestWords(from: string, to: string, limit = 20) {
    return this.dataSource.query(
      `
      SELECT
        v.id AS "vocabularyId",
        v.word,
        v.cefr_level AS "cefrLevel",
        v.part_of_speech AS "partOfSpeech",
        v.vietnamese_meaning AS "vietnameseMeaning",
        t.name_vi AS "topicName",
        COUNT(a.id)::int AS "totalAnswers",
        COUNT(a.id) FILTER (WHERE a.grading_status IN ('incorrect', 'phonetic_match'))::int AS "wrongAnswers",
        ROUND(
          (COUNT(a.id) FILTER (WHERE a.grading_status IN ('incorrect', 'phonetic_match'))::numeric * 100.0)
          / NULLIF(COUNT(a.id), 0),
          1
        )::float AS "wrongRatePercent",
        COALESCE(ROUND(AVG(a.response_time_ms)), 0)::int AS "avgResponseMs"
      FROM quiz_attempt_answers a
      INNER JOIN vocabularies v ON v.id = a.vocabulary_id
      INNER JOIN topics t ON t.id = v.topic_id
      WHERE (a.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1::date AND $2::date
      GROUP BY v.id, v.word, v.cefr_level, v.part_of_speech, v.vietnamese_meaning, t.name_vi
      HAVING COUNT(a.id) >= 1
      ORDER BY "wrongRatePercent" DESC, "wrongAnswers" DESC, "totalAnswers" DESC
      LIMIT $3;
      `,
      [from, to, limit],
    );
  }

  private async queryAuditLogsInRange(from: string, to: string) {
    return this.dataSource.query(
      `
      SELECT
        al.id,
        to_char(al.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI:SS') AS "createdAt",
        COALESCE(u.email, 'system') AS "actorEmail",
        al.action,
        al.target_type AS "targetType",
        COALESCE(al.target_id, '') AS "targetId",
        al.status,
        COALESCE(al.ip_address, '') AS "ipAddress"
      FROM audit_logs al
      LEFT JOIN users u ON u.id = al.actor_user_id
      WHERE (al.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1::date AND $2::date
      ORDER BY al.created_at DESC, al.id DESC
      LIMIT 5000;
      `,
      [from, to],
    );
  }

  async getAnalytics(query: AdminAnalyticsQueryDto) {
    const { from, to } = this.resolveDateRange(query.from, query.to);

    const [
      dailyTrend,
      learnersPreview,
      vocabBreakdownRaw,
      hardestWords,
      totalsRow,
    ] = await Promise.all([
      this.queryDailyTrend(from, to),
      this.queryLearnersReport(20),
      this.queryVocabularyBreakdown(),
      this.queryHardestWords(from, to, 15),
      this.dataSource.query(
        `
        SELECT
          (SELECT COUNT(*)::int FROM users WHERE role = 'learner') AS "totalLearners",
          (SELECT COUNT(*)::int FROM users WHERE role = 'learner' AND (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1::date AND $2::date) AS "newLearnersInRange",
          (SELECT COUNT(DISTINCT user_id)::int FROM daily_study_logs WHERE study_date BETWEEN $1::date AND $2::date) AS "activeLearnersInRange",
          (SELECT COUNT(*)::int FROM vocabularies) AS "totalVocabularies",
          (SELECT COUNT(*)::int FROM lessons) AS "totalLessons",
          (SELECT COUNT(*)::int FROM quiz_attempts WHERE status = 'submitted' AND submitted_at IS NOT NULL AND (submitted_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1::date AND $2::date) AS "totalAttemptsInRange",
          (SELECT COUNT(*)::int FROM quiz_attempts WHERE status = 'submitted' AND score_percentage >= 80 AND submitted_at IS NOT NULL AND (submitted_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1::date AND $2::date) AS "passedAttemptsInRange",
          (SELECT COALESCE(SUM(words_learned), 0)::int FROM daily_study_logs WHERE study_date BETWEEN $1::date AND $2::date) AS "wordsLearnedInRange",
          (SELECT COALESCE(SUM(words_reviewed), 0)::int FROM daily_study_logs WHERE study_date BETWEEN $1::date AND $2::date) AS "wordsReviewedInRange";
        `,
        [from, to],
      ),
    ]);

    const t = totalsRow[0] || {};
    const totalAttemptsInRange = Number(t.totalAttemptsInRange ?? 0);
    const passedAttemptsInRange = Number(t.passedAttemptsInRange ?? 0);
    const passRatePercent =
      totalAttemptsInRange > 0
        ? Math.round((passedAttemptsInRange * 1000) / totalAttemptsInRange) / 10
        : 0;

    // Gom phân bố theo cấp độ CEFR cho biểu đồ gọn
    const cefrSummaryMap = new Map<string, { cefrLevel: string; vocabCount: number; lessonCount: number }>();
    for (const row of vocabBreakdownRaw) {
      const lv = String(row.cefrLevel);
      const cur = cefrSummaryMap.get(lv) ?? { cefrLevel: lv, vocabCount: 0, lessonCount: 0 };
      cur.vocabCount += Number(row.vocabCount ?? 0);
      cur.lessonCount += Number(row.lessonCount ?? 0);
      cefrSummaryMap.set(lv, cur);
    }

    return {
      range: { from, to },
      summary: {
        totalLearners: Number(t.totalLearners ?? 0),
        newLearnersInRange: Number(t.newLearnersInRange ?? 0),
        activeLearnersInRange: Number(t.activeLearnersInRange ?? 0),
        totalVocabularies: Number(t.totalVocabularies ?? 0),
        totalLessons: Number(t.totalLessons ?? 0),
        totalAttemptsInRange,
        passedAttemptsInRange,
        passRatePercent,
        wordsLearnedInRange: Number(t.wordsLearnedInRange ?? 0),
        wordsReviewedInRange: Number(t.wordsReviewedInRange ?? 0),
      },
      dailyTrend,
      cefrSummary: Array.from(cefrSummaryMap.values()),
      hardestWords,
      learnersPreview,
    };
  }

  private addStyledSheet(
    wb: ExcelJS.Workbook,
    sheetName: string,
    columns: Array<{ header: string; key: string; width: number }>,
    rows: Array<Record<string, unknown>>,
  ) {
    const ws = wb.addWorksheet(sheetName);
    ws.columns = columns;
    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF4F46E5' },
    };
    ws.views = [{ state: 'frozen', ySplit: 1 }];

    for (const r of rows) {
      const sanitized: Record<string, string | number> = {};
      for (const col of columns) {
        sanitized[col.key] = sanitizeExportCell(r[col.key]);
      }
      ws.addRow(sanitized);
    }
  }

  private buildCsvBuffer(
    columns: Array<{ header: string; key: string }>,
    rows: Array<Record<string, unknown>>,
  ): Buffer {
    const lines = [columns.map((c) => csvEscape(c.header)).join(',')];
    for (const r of rows) {
      lines.push(columns.map((c) => csvEscape(r[c.key])).join(','));
    }
    return Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf8');
  }

  async exportReport(
    adminId: number,
    query: AdminExportQueryDto,
    ipAddress?: string,
  ): Promise<{ buffer: Buffer; filename: string; contentType: string }> {
    const { from, to } = this.resolveDateRange(query.from, query.to);
    const reportType: AdminReportType = query.type ?? 'all';
    const format: AdminExportFormat = query.format ?? 'xlsx';

    if (format === 'csv' && reportType === 'all') {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Định dạng CSV chỉ xuất từng loại báo cáo riêng (overview, learners, vocabulary hoặc audit_logs). Chọn Excel (.xlsx) để xuất tổng hợp cả 4 sheet.',
        details: null,
      });
    }

    const overviewCols = [
      { header: 'Ngày', key: 'date', width: 14 },
      { header: 'Học viên mới', key: 'newUsers', width: 15 },
      { header: 'Học viên hoạt động (DAU)', key: 'activeLearners', width: 24 },
      { header: 'Từ mới đã học', key: 'wordsLearned', width: 16 },
      { header: 'Từ đã ôn tập', key: 'wordsReviewed', width: 16 },
      { header: 'Tổng lượt nộp bài', key: 'totalAttempts', width: 18 },
      { header: 'Lượt đạt >= 80%', key: 'passedAttempts', width: 18 },
      { header: 'Điểm TB (%)', key: 'avgScore', width: 14 },
    ];

    const learnersCols = [
      { header: 'ID', key: 'id', width: 8 },
      { header: 'Email', key: 'email', width: 28 },
      { header: 'Họ và tên', key: 'fullName', width: 24 },
      { header: 'Mục tiêu CEFR', key: 'targetLevel', width: 14 },
      { header: 'Trạng thái hoạt động', key: 'isActive', width: 20 },
      { header: 'Ngày tham gia', key: 'joinedDate', width: 14 },
      { header: 'Streak hiện tại', key: 'currentStreak', width: 16 },
      { header: 'Streak dài nhất', key: 'longestStreak', width: 16 },
      { header: 'Bài đã hoàn thành', key: 'completedLessons', width: 18 },
      { header: 'Điểm TB cao nhất (%)', key: 'avgBestScore', width: 20 },
      { header: 'Tổng từ SM-2', key: 'learnedWords', width: 15 },
      { header: 'Hộp 1', key: 'box1', width: 10 },
      { header: 'Hộp 2', key: 'box2', width: 10 },
      { header: 'Hộp 3', key: 'box3', width: 10 },
      { header: 'Hộp 4', key: 'box4', width: 10 },
      { header: 'Hộp 5', key: 'box5', width: 10 },
    ];

    const vocabCols = [
      { header: 'ID từ', key: 'vocabularyId', width: 10 },
      { header: 'Từ tiếng Anh', key: 'word', width: 20 },
      { header: 'CEFR', key: 'cefrLevel', width: 10 },
      { header: 'Loại từ', key: 'partOfSpeech', width: 12 },
      { header: 'Nghĩa tiếng Việt', key: 'vietnameseMeaning', width: 28 },
      { header: 'Chủ đề', key: 'topicName', width: 26 },
      { header: 'Tổng lượt trả lời', key: 'totalAnswers', width: 18 },
      { header: 'Số lượt sai', key: 'wrongAnswers', width: 14 },
      { header: 'Tỷ lệ sai (%)', key: 'wrongRatePercent', width: 15 },
      { header: 'TG phản hồi TB (ms)', key: 'avgResponseMs', width: 20 },
    ];

    const auditCols = [
      { header: 'ID', key: 'id', width: 10 },
      { header: 'Thời gian (UTC+7)', key: 'createdAt', width: 22 },
      { header: 'Người thực hiện', key: 'actorEmail', width: 28 },
      { header: 'Hành động', key: 'action', width: 26 },
      { header: 'Đối tượng', key: 'targetType', width: 16 },
      { header: 'Mã đối tượng', key: 'targetId', width: 14 },
      { header: 'Trạng thái', key: 'status', width: 14 },
      { header: 'IP', key: 'ipAddress', width: 18 },
    ];

    let buffer: Buffer;
    let contentType: string;
    const filename = `lexitag-report-${reportType}-${from}_to_${to}.${format}`;

    if (format === 'csv') {
      if (reportType === 'overview') {
        const rows = await this.queryDailyTrend(from, to);
        buffer = this.buildCsvBuffer(overviewCols, rows);
      } else if (reportType === 'learners') {
        const rows = await this.queryLearnersReport();
        buffer = this.buildCsvBuffer(learnersCols, rows);
      } else if (reportType === 'vocabulary') {
        const rows = await this.queryHardestWords(from, to, 200);
        buffer = this.buildCsvBuffer(vocabCols, rows);
      } else {
        const rows = await this.queryAuditLogsInRange(from, to);
        buffer = this.buildCsvBuffer(auditCols, rows);
      }
      contentType = 'text/csv; charset=utf-8';
    } else {
      const wb = new ExcelJS.Workbook();
      wb.creator = 'LexiTag Admin Portal';
      wb.created = new Date();

      if (reportType === 'all' || reportType === 'overview') {
        const rows = await this.queryDailyTrend(from, to);
        this.addStyledSheet(wb, 'Tong_quan_theo_ngay', overviewCols, rows);
      }
      if (reportType === 'all' || reportType === 'learners') {
        const rows = await this.queryLearnersReport();
        this.addStyledSheet(wb, 'Tien_do_hoc_vien', learnersCols, rows);
      }
      if (reportType === 'all' || reportType === 'vocabulary') {
        const rows = await this.queryHardestWords(from, to, 200);
        this.addStyledSheet(wb, 'Tu_vung_hay_sai', vocabCols, rows);
      }
      if (reportType === 'all' || reportType === 'audit_logs') {
        const rows = await this.queryAuditLogsInRange(from, to);
        this.addStyledSheet(wb, 'Nhat_ky_kiem_toan', auditCols, rows);
      }

      const arrayBuf = await wb.xlsx.writeBuffer();
      buffer = Buffer.from(arrayBuf);
      contentType =
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    }

    await this.auditService.log({
      actorUserId: adminId,
      action: 'ADMIN_REPORT_EXPORTED',
      targetType: 'report',
      targetId: `${reportType}:${format}`,
      status: 'SUCCESS',
      ipAddress,
    });

    return { buffer, filename, contentType };
  }
}
