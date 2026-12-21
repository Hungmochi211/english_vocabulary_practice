import { IsEnum, IsOptional } from 'class-validator';

export enum TargetCefrLevelDto {
  A1 = 'A1',
  A2 = 'A2',
  B1 = 'B1',
  B2 = 'B2',
  C1 = 'C1',
  C2 = 'C2',
  TOEIC_500 = 'TOEIC_500',
  TOEIC_700 = 'TOEIC_700',
  TOEIC_850 = 'TOEIC_850',
  IELTS_5_5 = 'IELTS_5_5',
  IELTS_6_5 = 'IELTS_6_5',
  IELTS_7_5 = 'IELTS_7_5',
}

export class ExtractReadingDto {
  @IsOptional()
  @IsEnum(TargetCefrLevelDto, {
    message:
      'Trình độ mục tiêu phải thuộc A1–C2, TOEIC (TOEIC_500/700/850) hoặc IELTS (IELTS_5_5/6_5/7_5)',
  })
  targetLevel?: TargetCefrLevelDto = TargetCefrLevelDto.B1;
}
