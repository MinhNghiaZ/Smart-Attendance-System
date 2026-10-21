import { AuthController } from './auth.controller';

describe('AuthController', () => {
  let controller: AuthController;
  let mockAuthService: any;

  const USER_ID = '01950000-0000-7000-8000-000000000001';

  beforeEach(() => {
    mockAuthService = {
      googleLogin: jest.fn().mockResolvedValue(undefined),
      login: jest.fn().mockResolvedValue(undefined),
      logout: jest.fn().mockResolvedValue(undefined),
      refresh: jest.fn().mockResolvedValue(undefined),
      getMe: jest.fn().mockResolvedValue({ userId: USER_ID, username: 'admin' }),
      changePassword: jest
        .fn()
        .mockResolvedValue({ message: 'Password updated' }),
    };

    controller = new AuthController(mockAuthService);
  });

  it('POST /auth/google should forward dto, res, ip, and user-agent', async () => {
    const req = {
      ip: '172.16.0.10',
      headers: { 'user-agent': 'Chrome/120' },
    } as any;
    const res = {} as any;
    const dto = { accessToken: 'google-token' };

    await controller.googleLogin(req, dto, res);
    expect(mockAuthService.googleLogin).toHaveBeenCalledWith(
      dto,
      res,
      '172.16.0.10',
      'Chrome/120',
    );
  });

  it('POST /auth/login should forward credentials, res, and fallback ip/ua when missing', async () => {
    const res = {} as any;
    const dto = { username: 'admin', password: 'Password@123' };

    await controller.login(dto, res, {} as any);
    expect(mockAuthService.login).toHaveBeenCalledWith(
      dto,
      res,
      '0.0.0.0',
      'Unknown Device',
    );
  });

  it('POST /auth/logout should pass jti, exp, sub, res, ip, and ua', async () => {
    const req = {
      user: { jti: 'jti-123', exp: 999999999, sub: USER_ID },
      socket: { remoteAddress: '10.0.0.5' },
      headers: {},
    } as any;
    const res = {} as any;

    await controller.logout(req, res);
    expect(mockAuthService.logout).toHaveBeenCalledWith(
      'jti-123',
      999999999,
      USER_ID,
      res,
      '10.0.0.5',
      'Unknown Device',
    );
  });

  it('POST /auth/refresh should extract refresh_token cookie or fallback to empty string', async () => {
    const res = {} as any;
    await controller.refresh(
      { cookies: { refresh_token: 'rt-abc' } } as any,
      res,
    );
    expect(mockAuthService.refresh).toHaveBeenCalledWith('rt-abc', res);

    await controller.refresh({ cookies: {} } as any, res);
    expect(mockAuthService.refresh).toHaveBeenLastCalledWith('', res);
  });

  it('GET /auth/me and POST /auth/change-password should use authenticated user sub', async () => {
    const req = {
      user: { sub: USER_ID },
      ip: '127.0.0.1',
      headers: { 'user-agent': 'Jest' },
    } as any;

    const me = await controller.me(req);
    expect(me).toEqual({ userId: USER_ID, username: 'admin' });

    const dto = {
      currentPassword: 'OldPassword@1',
      newPassword: 'NewPassword@2',
    };
    const pwRes = await controller.changePassword(req, dto as any);
    expect(pwRes).toEqual({ message: 'Password updated' });
    expect(mockAuthService.changePassword).toHaveBeenCalledWith(
      USER_ID,
      dto,
      '127.0.0.1',
      'Jest',
    );
  });
});
