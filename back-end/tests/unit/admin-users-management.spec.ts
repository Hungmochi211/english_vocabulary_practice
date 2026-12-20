import { ConflictException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import { AuditService } from '../../src/modules/audit/audit.service';
import { UsersService } from '../../src/modules/users/users.service';
import { CefrLevel } from '../../src/modules/vocabulary/entities/vocabulary.entity';

describe('UsersService — Admin Create User & Reset Password', () => {
  let dataSource: { query: jest.Mock };
  let auditService: { log: jest.Mock };
  let service: UsersService;

  beforeEach(() => {
    dataSource = { query: jest.fn() };
    auditService = { log: jest.fn().mockResolvedValue(undefined) };
    service = new UsersService(
      dataSource as unknown as DataSource,
      auditService as unknown as AuditService,
    );
  });

  it('tạo tài khoản mới, băm bcrypt, khởi tạo user_streaks và ghi ADMIN_USER_CREATED', async () => {
    dataSource.query
      .mockResolvedValueOnce([]) // email chưa tồn tại
      .mockResolvedValueOnce([
        {
          id: 42,
          email: 'newuser@vnua.edu.vn',
          fullName: 'Nguyễn Văn Mới',
          role: 'learner',
          targetLevel: 'B1',
          isActive: true,
          createdAt: '2026-12-20T07:40:00.000Z',
        },
      ]) // INSERT users
      .mockResolvedValueOnce([]); // INSERT user_streaks

    const created = await service.createUserByAdmin(
      3,
      {
        email: 'NewUser@vnua.edu.vn',
        fullName: 'Nguyễn Văn Mới',
        password: 'Password123',
        role: 'learner',
        targetLevel: CefrLevel.B1,
      },
      '127.0.0.1',
    );

    expect(created.id).toBe(42);
    expect(created.email).toBe('newuser@vnua.edu.vn');
    const insertParams = dataSource.query.mock.calls[1][1];
    expect(await bcrypt.compare('Password123', insertParams[1])).toBe(true);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 3,
        action: 'ADMIN_USER_CREATED',
        targetId: 42,
      }),
    );
  });

  it('ném 409 EMAIL_ALREADY_EXISTS khi tạo tài khoản trùng email', async () => {
    dataSource.query.mockResolvedValueOnce([{ id: 10 }]);
    await expect(
      service.createUserByAdmin(3, {
        email: 'dup@vnua.edu.vn',
        fullName: 'Dup',
        password: 'Password123',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('đặt lại mật khẩu: băm bcrypt, tăng token_version, thu hồi refresh_sessions và ghi audit log', async () => {
    dataSource.query
      .mockResolvedValueOnce([{ id: 15, email: 'sv15@vnua.edu.vn' }]) // UPDATE users
      .mockResolvedValueOnce([]); // UPDATE refresh_sessions

    const res = await service.resetUserPasswordByAdmin(
      3,
      15,
      { newPassword: 'NewPassword99' },
      '127.0.0.1',
    );

    expect(res).toEqual({
      userId: 15,
      email: 'sv15@vnua.edu.vn',
      sessionsRevoked: true,
    });
    const updateSql: string = dataSource.query.mock.calls[0][0];
    const updateParams = dataSource.query.mock.calls[0][1];
    expect(updateSql).toContain('token_version = token_version + 1');
    expect(await bcrypt.compare('NewPassword99', updateParams[0])).toBe(true);
    expect(dataSource.query.mock.calls[1][0]).toContain('UPDATE refresh_sessions');
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 3,
        action: 'ADMIN_USER_PASSWORD_RESET',
        targetId: 15,
      }),
    );
  });

  it('ném 404 USER_NOT_FOUND khi đặt lại mật khẩu cho user không tồn tại', async () => {
    dataSource.query.mockResolvedValueOnce([]);
    await expect(
      service.resetUserPasswordByAdmin(3, 999999, { newPassword: 'NewPassword99' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
