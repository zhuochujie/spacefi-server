import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

export class TransferContributionDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(/^0x[0-9a-f]{40}$/)
  toAddress!: string;

  // Contribution uses the same 18-decimal base units as the stored balance.
  @IsString()
  @Matches(/^[1-9]\d{0,27}$/)
  amount!: string;
}
