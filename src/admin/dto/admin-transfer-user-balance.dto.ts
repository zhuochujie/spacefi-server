import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  ValidateIf,
} from 'class-validator';
import { AccountBalanceLogToken } from 'src/account/entities/account-balance-log.entity';

export enum AdminTransferDestination {
  Account = 'account',
  BuybackPool = 'buyback_pool',
}

export class AdminTransferUserBalanceDto {
  @IsEnum(AdminTransferDestination)
  @IsOptional()
  destination = AdminTransferDestination.Account;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @ValidateIf(
    (dto: AdminTransferUserBalanceDto) =>
      dto.destination === AdminTransferDestination.Account,
  )
  @IsString()
  @Matches(/^0x[a-fA-F0-9]{40}$/)
  toAddress?: string;

  @IsEnum(AccountBalanceLogToken)
  token!: AccountBalanceLogToken;

  @IsString()
  @Matches(/^[1-9]\d*$/)
  amount!: string;
}
