import { Transform, Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export enum AdminAccountSortBy {
  Id = 'id',
  Address = 'address',
  RefCode = 'refCode',
  CreatedAt = 'createdAt',
  Balance = 'balance',
  UsdtBalance = 'usdtBalance',
  ContributionBalance = 'contributionBalance',
  ContributionBurnBalance = 'contributionBurnBalance',
  VipLevel = 'vipLevel',
  ManualVipLevel = 'manualVipLevel',
  NodeLevel = 'nodeLevel',
  IsMarketMaker = 'isMarketMaker',
  MarketMakerWhitelisted = 'marketMakerWhitelisted',
  IsFrozen = 'isFrozen',
  TeamCount = 'teamCount',
  TeamPerformance = 'teamPerformance',
}

export enum AdminSortOrder {
  Asc = 'ASC',
  Desc = 'DESC',
}

export class AdminAccountListQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  pageSize = 20;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  refCode?: string;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  vipLevel?: number;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  nodeLevel?: number;

  @IsEnum(AdminAccountSortBy)
  @IsOptional()
  sortBy = AdminAccountSortBy.CreatedAt;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  @IsEnum(AdminSortOrder)
  @IsOptional()
  sortOrder = AdminSortOrder.Desc;
}
