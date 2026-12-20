import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../../src/modules/audit/audit.service';
import {
  AdminReportsService,
  sanitizeExportCell,
} from '../../src/modules/gamification/admin-reports.service';

describe('AdminReportsService (Thống kê & Export Excel/CSV)', () => {
  let dataSource: { query: jest.Mock };
  let auditService: { log: jest.Mock };
  let service: AdminReportsService;

  beforeEach(() => {
    dataSource = { query: jest.fn() };
    auditService = { log: jest.fn().mockResolvedValue(undefined) };
    service = new AdminReportsService(
      dataSource as unknown as DataSource,
      auditService as unknown as AuditService,
    );
  });

  it('chống CSV/Excel Formula Injection cho các ô bắt đầu bằng =, +, -, @', () => {
    expect(sanitizeExportCell('=CMD()')).toBe("'=CMD()");
    expect(sanitizeExportCell('+1+1')).toBe("'+1+1");
    expect(sanitizeExportCell('-SUM(A1)')).toBe("'-SUM(A1)");
    expect(sanitizeExportCell('@malicious')).toBe("'@malicious");
    expect(sanitizeExportCell('normal text')).toBe('normal text');
    expect(sanitizeExportCell(42)).toBe(42);
  });

  it('từ chối khoảng ngày không hợp lệ (from > to hoặc > 365 ngày)', () => {
    expect(() => service.resolveDateRange('2026-12-20', '2026-12-01')).toThrow(BadRequestException);
    expect(() => service.resolveDateRange('2025-01-01', '2026-12-20')).toThrow(BadRequestException);
    expect(service.resolveDateRange('2026-12-01', '2026-12-20')).toEqual({
      from: '2026-12-01',
      to: '2026-12-20',
    });
  });

  it('xuất CSV có UTF-8 BOM, chống công thức độc hại và ghi audit log ADMIN_REPORT_EXPORTED', async () => {
    dataSource.query.mockResolvedValueOnce([
      {
        date: '2026-12-20',
        newUsers: 2,
        activeLearners: 5,
        wordsLearned: 40,
        wordsReviewed: 25,
        totalAttempts: 6,
        passedAttempts: 5,
        avgScore: 86.5,
      },
    ]);

    const res = await service.exportReport(
      3,
      { type: 'overview', format: 'csv', from: '2026-12-01', to: '2026-12-20' },
      '127.0.0.1',
    );

    const text = res.buffer.toString('utf8');
    expect(text.startsWith('\uFEFF')).toBe(true);
    expect(text).toContain('2026-12-20,2,5,40,25,6,5,86.5');
    expect(res.filename).toBe('lexitag-report-overview-2026-12-01_to_2026-12-20.csv');
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 3,
        action: 'ADMIN_REPORT_EXPORTED',
        targetId: 'overview:csv',
      }),
    );
  });

  it('xuất Excel tổng hợp (type=all) tạo buffer .xlsx hợp lệ (PK signature) và ghi audit log', async () => {
    dataSource.query
      .mockResolvedValueOnce([]) // overview
      .mockResolvedValueOnce([]) // learners
      .mockResolvedValueOnce([]) // vocabulary
      .mockResolvedValueOnce([]); // audit_logs

    const res = await service.exportReport(
      3,
      { type: 'all', format: 'xlsx', from: '2026-12-01', to: '2026-12-20' },
      '127.0.0.1',
    );

    expect(res.buffer.slice(0, 2).toString('ascii')).toBe('PK');
    expect(res.contentType).toContain('spreadsheetml.sheet');
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ADMIN_REPORT_EXPORTED', targetId: 'all:xlsx' }),
    );
  });

  it('chặn xuất CSV khi type=all (yêu cầu chọn loại cụ thể hoặc dùng xlsx)', async () => {
    await expect(
      service.exportReport(3, { type: 'all', format: 'csv', from: '2026-12-01', to: '2026-12-20' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
