import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';

function makeCtx(headers: Record<string, string> = {}, user?: unknown) {
  const req: { headers: Record<string, string>; user?: unknown } = { headers, user };
  const ctx = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => req }),
  };
  return { req, ctx: ctx as never };
}

describe('JwtAuthGuard', () => {
  const reflector = (isPublic: boolean) => ({ getAllAndOverride: jest.fn().mockReturnValue(isPublic) });

  it('lets public routes through without a token', async () => {
    const guard = new JwtAuthGuard({} as never, reflector(true) as never);
    await expect(guard.canActivate(makeCtx().ctx)).resolves.toBe(true);
  });

  it('rejects a missing token', async () => {
    const guard = new JwtAuthGuard({} as never, reflector(false) as never);
    await expect(guard.canActivate(makeCtx().ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an invalid token', async () => {
    const jwt = { verifyAsync: jest.fn().mockRejectedValue(new Error('bad')) };
    const guard = new JwtAuthGuard(jwt as never, reflector(false) as never);
    await expect(
      guard.canActivate(makeCtx({ authorization: 'Bearer nope' }).ctx),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a non-Bearer header', async () => {
    const guard = new JwtAuthGuard({ verifyAsync: jest.fn() } as never, reflector(false) as never);
    await expect(
      guard.canActivate(makeCtx({ authorization: 'Basic abc' }).ctx),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('attaches the user for a valid token', async () => {
    const payload = { sub: 'u1', clinicId: 'c1', role: 'OWNER' };
    const jwt = { verifyAsync: jest.fn().mockResolvedValue(payload) };
    const guard = new JwtAuthGuard(jwt as never, reflector(false) as never);
    const { req, ctx } = makeCtx({ authorization: 'Bearer good.token' });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.user).toEqual(payload);
  });
});

describe('RolesGuard', () => {
  const guard = (roles?: string[]) =>
    new RolesGuard({ getAllAndOverride: jest.fn().mockReturnValue(roles) } as never);

  it('allows routes with no role requirement', () => {
    expect(guard(undefined).canActivate(makeCtx().ctx)).toBe(true);
  });

  it('allows a matching role', () => {
    expect(guard(['OWNER']).canActivate(makeCtx({}, { role: 'OWNER' }).ctx)).toBe(true);
  });

  it('forbids a different role', () => {
    expect(() => guard(['OWNER']).canActivate(makeCtx({}, { role: 'STAFF' }).ctx)).toThrow(ForbiddenException);
  });

  it('forbids when there is no user', () => {
    expect(() => guard(['OWNER']).canActivate(makeCtx().ctx)).toThrow(ForbiddenException);
  });
});