import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { AdminPageQueryDto } from './admin-page-query.dto';

export class AdminDonationRoundsDto extends AdminPageQueryDto {
  @IsOptional() @IsString() @MaxLength(64) roundNo?: string;
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsOptional()
  @Matches(/^0x[0-9a-f]{40}$/)
  address?: string;
}
