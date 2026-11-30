import { Transform } from 'class-transformer';
import { IsEnum, IsString, Matches } from 'class-validator';
import { BuybackToken } from '../buyback.enums';

export class AdminBuybackPoolToAccountDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(/^0x[a-fA-F0-9]{40}$/)
  toAddress!: string;

  @IsEnum(BuybackToken)
  token!: BuybackToken;

  @IsString()
  @Matches(/^[1-9]\d*$/)
  amount!: string;
}
