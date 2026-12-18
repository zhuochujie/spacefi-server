import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { Account } from '../account/entities/account.entity';
import { IS_PUBLIC_KEY } from '../common/decorators/public.decorator';

const ALLOW_WHEN_FROZEN = 'account:allow-when-frozen';
export const AllowWhenFrozen = () => SetMetadata(ALLOW_WHEN_FROZEN, true);

@Injectable()
export class AccountFreezeGuard implements CanActivate {
  constructor(
    private readonly db: DataSource,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    // AuthGuard runs first. Public login/registration has no authenticated account.
    if (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    if (!request.account?.sub) throw new UnauthorizedException('UNAUTHORIZED');
    if (
      ['GET', 'HEAD', 'OPTIONS'].includes(request.method) ||
      this.reflector.get<boolean>(ALLOW_WHEN_FROZEN, context.getHandler())
    )
      return true;
    const account = await this.db.getRepository(Account).findOne({
      where: { id: request.account.sub },
      select: { id: true, isFrozen: true },
    });
    if (!account) throw new UnauthorizedException('UNAUTHORIZED');
    if (account.isFrozen) throw new ForbiddenException('ACCOUNT_FROZEN');
    return true;
  }
}
