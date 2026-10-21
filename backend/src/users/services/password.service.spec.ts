import { PasswordService } from './password.service';

describe('PasswordService', () => {
  let service: PasswordService;

  beforeEach(() => {
    service = new PasswordService();
  });

  it('generateTemporaryPassword should return a 12-char password satisfying complexity policy', () => {
    for (let i = 0; i < 20; i++) {
      const pwd = service.generateTemporaryPassword();
      expect(pwd).toHaveLength(12);
      expect(pwd).toMatch(/[A-Z]/);
      expect(pwd).toMatch(/[a-z]/);
      expect(pwd).toMatch(/[0-9]/);
      expect(pwd).toMatch(/[!@#$%^&*]/);
    }
  });

  it('hashPassword and verifyPassword should hash and verify passwords accurately', async () => {
    const raw = 'SecurePass@2026';
    const hash = await service.hashPassword(raw);
    expect(hash).not.toBe(raw);
    expect(await service.verifyPassword(raw, hash)).toBe(true);
    expect(await service.verifyPassword('WrongPass@2026', hash)).toBe(false);
  });
});
