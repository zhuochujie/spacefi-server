import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export class DonationPageQueryDto {
  @Type(() => Number) @IsInt() @Min(1) @IsOptional() page = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(100) @IsOptional() pageSize = 20;
}

export class DonationTicketPageQueryDto extends DonationPageQueryDto {
  @Type(() => Number) @IsInt() @Min(1) @IsOptional() roundId?: number;
  @IsIn(['history']) @IsOptional() scope?: 'history';
}
