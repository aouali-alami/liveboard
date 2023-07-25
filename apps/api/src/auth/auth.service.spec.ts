import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { hashSync } from 'bcryptjs';
import type { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const user = {
    id: 'user-1',
    email: 'anna@liveboard.dev',
    name: 'Anna',
    passwordHash: hashSync('demo1234', 4),
    createdAt: new Date(),
  };

  const users = { findUnique: jest.fn(), create: jest.fn() };
  const jwt = new JwtService({ secret: 'test-secret' });
  const service = new AuthService({ user: users } as unknown as PrismaService, jwt);

  beforeEach(() => jest.resetAllMocks());

  it('issues a token that verifies back to the same user', async () => {
    users.findUnique.mockResolvedValue(user);

    const session = await service.login({ email: user.email, password: 'demo1234' });

    expect(session.user).toEqual({ id: user.id, name: user.name, email: user.email });
    await expect(service.verifyToken(session.accessToken)).resolves.toEqual(session.user);
  });

  it('rejects a wrong password and an unknown email with the same error', async () => {
    users.findUnique.mockResolvedValueOnce(user).mockResolvedValueOnce(null);

    const wrongPassword = await service
      .login({ email: user.email, password: 'nope' })
      .catch((e) => e);
    const unknownEmail = await service
      .login({ email: 'nobody@liveboard.dev', password: 'demo1234' })
      .catch((e) => e);

    expect(wrongPassword).toBeInstanceOf(UnauthorizedException);
    expect(unknownEmail).toBeInstanceOf(UnauthorizedException);
    expect(unknownEmail.message).toBe(wrongPassword.message);
  });

  it('refuses to register an email twice', async () => {
    users.findUnique.mockResolvedValue(user);

    await expect(
      service.register({ email: user.email, name: 'Anna', password: 'demo1234' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(users.create).not.toHaveBeenCalled();
  });

  it('stores a hash, never the password', async () => {
    users.findUnique.mockResolvedValue(null);
    users.create.mockImplementation(({ data }) => Promise.resolve({ ...user, ...data }));

    await service.register({ email: 'new@liveboard.dev', name: 'New', password: 'demo1234' });

    const { data } = users.create.mock.calls[0][0];
    expect(data.passwordHash).not.toContain('demo1234');
    expect(data).not.toHaveProperty('password');
  });

  it('rejects a tampered token', async () => {
    await expect(service.verifyToken('not-a-token')).rejects.toThrow();
  });
});
