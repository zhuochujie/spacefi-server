import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AccountFreezeGuard, ReadOnlyOperation } from './account-freeze.guard';
import { Public } from '../common/decorators/public.decorator';

class Endpoints {
  @Public() login() {}
  @ReadOnlyOperation() quote() {}
  withdraw() {}
}

describe('account freeze', () => {
  const findOne = jest.fn();
  const guard = new AccountFreezeGuard(
    { getRepository: () => ({ findOne }) } as unknown as DataSource,
    new Reflector(),
  );
  const context = (method: string, handler = Endpoints.prototype.withdraw) =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ method, account: { sub: 42 } }),
      }),
      getClass: () => Endpoints,
      getHandler: () => handler,
    }) as unknown as ExecutionContext;

  beforeEach(() => findOne.mockReset());
  it('keeps login, reads and read-only POST quotes available', async () => {
    for (const ctx of [
      context('POST', Endpoints.prototype.login),
      context('GET'),
      context('POST', Endpoints.prototype.quote),
    ]) {
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
    }
    expect(findOne).not.toHaveBeenCalled();
  });
  it('rechecks current state on every write using the same login', async () => {
    const ctx = context('POST');
    findOne
      .mockResolvedValueOnce({ isFrozen: false })
      .mockResolvedValueOnce({ isFrozen: true })
      .mockResolvedValueOnce({ isFrozen: false });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });
});
