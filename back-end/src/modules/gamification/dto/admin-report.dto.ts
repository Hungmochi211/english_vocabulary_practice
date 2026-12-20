import { IsIn, IsOptional, Matches } from 'class-validator';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const REPORT_TYPES = [
  'all',
  'overview',
  'learners',
  'vocabulary',
  'audit_logs',
] as const;
export type AdminReportType = (typeof REPORT_TYPES)[number];

export const EXPORT_FORMATS = ['xlsx', 'csv'] as const;
export type AdminExportFormat = (typeof EXPORT_FORMATS)[number];

export class AdminAnalyticsQueryDto {
  @IsOptional()
  @Matches(DATE_REGEX, { message: 'from phải có định dạng YYYY-MM-DD' })
  from?: string;

  @IsOptional()
  @Matches(DATE_REGEX, { message: 'to phải có định dạng YYYY-MM-DD' })
  to?: string;
}

export class AdminExportQueryDto extends AdminAnalyticsQueryDto {
  @IsOptional()
  @IsIn(REPORT_TYPES, {
    message: 'type phải thuộc all, overview, learners, vocabulary hoặc audit_logs',
  })
  type?: AdminReportType = 'all';

  @IsOptional()
  @IsIn(EXPORT_FORMATS, { message: 'format phải là xlsx hoặc csv' })
  format?: AdminExportFormat = 'xlsx';
}
