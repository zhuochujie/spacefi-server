import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export enum ContributionBurnLogType {
  TransferIn = 'transfer_in',
  Burn = 'burn',
}

@Entity()
@Index(['accountId', 'createdAt'])
export class ContributionBurnLog {
  @PrimaryGeneratedColumn() id!: number;
  @Column() accountId!: number;
  @Column({ type: 'varchar', length: 32 }) type!: ContributionBurnLogType;
  @Column({ type: 'numeric', precision: 28, scale: 0 }) amount!: string;
  @Column({ type: 'numeric', precision: 28, scale: 0 }) balanceBefore!: string;
  @Column({ type: 'numeric', precision: 28, scale: 0 }) balanceAfter!: string;
  @Column({ type: 'numeric', precision: 28, scale: 0, default: 0 })
  acceleratedSpace!: string;
  @Column({ type: 'integer' }) createdAt!: number;
}
