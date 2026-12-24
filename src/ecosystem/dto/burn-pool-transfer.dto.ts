import { IsString, Matches } from 'class-validator';

export class BurnPoolTransferDto {
  @IsString()
  @Matches(/^[1-9]\d{0,27}$/)
  amount!: string;
}
