import { ConflictException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';

const passwordHash = bcrypt.hashSync('Correct#Pass1', 4);
const dbUser = { id: 'u1', clinicId: 'c1', email: 'owner@x.test', role: 'OWNER', passwordHash };

function setup() {
  const db = { user: { findUnique: jest.fn(), create: jest.fn() } };
  const jwt = { signAsync: jest.fn().mockResolvedValue('signed.token') };
  return { db, jwt, service: new AuthService(db as never, jwt as never) };
}

describe('AuthService.login', () => {
  it('returns a token and a safe user object', async () => {
    const { service, db, jwt } = setup();
    db.user.findUnique.mockResolvedValue(dbUser);
    const res = await service.login('Owner@X.test', 'Correct#Pass1');
    expect(res.accessToken).toBe('signed.token');
    expect(res.user).toEqual({ id: 'u1', email: 'owner@x.test', role: 'OWNER', clinicId: 'c1' });
    expect(JSON.stringify(res)).not.toContain('passwordHash');
    expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 'u1', clinicId: 'c1', role: 'OWNER' });
    expect(db.user.findUnique).toHaveBeenCalledWith({ where: { email: 'owner@x.test' } });
  });

  it('rejects a wrong password', async () => {
    const { service, db } = setup();
    db.user.findUnique.mockResolvedValue(dbUser);
    await expect(service.login('owner@x.test', 'wrong')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an unknown email with the same error', async () => {
    const { service, db } = setup();
    db.user.findUnique.mockResolvedValue(null);
    await expect(service.login('nobody@x.test', 'anything')).rejects.toThrow('Invalid email or password');
  });
});

describe('AuthService.createStaff', () => {
  it('creates a STAFF user with a hashed password', async () => {
    const { service, db } = setup();
    db.user.findUnique.mockResolvedValue(null);
    db.user.create.mockImplementation(async ({ data }) => ({ id: 'u2', ...data }));
    const res = await service.createStaff('c1', 'Desk@X.test', 'Reception#2026');
    expect(res).toEqual({ id: 'u2', email: 'desk@x.test', role: 'STAFF' });
    const stored = db.user.create.mock.calls[0][0].data;
    expect(stored.passwordHash).not.toBe('Reception#2026');
    expect(bcrypt.compareSync('Reception#2026', stored.passwordHash)).toBe(true);
  });

  it('rejects a duplicate email', async () => {
    const { service, db } = setup();
    db.user.findUnique.mockResolvedValue({ id: 'u1' });
    await expect(service.createStaff('c1', 'owner@x.test', 'Reception#2026')).rejects.toBeInstanceOf(ConflictException);
  });
});