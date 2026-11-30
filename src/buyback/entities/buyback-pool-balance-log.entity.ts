import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { BuybackPoolBalanceLogType, BuybackToken } from '../buyback.enums';

@Entity()
@Index(['createdAt'])
@Index(['sourceAccountId', 'createdAt'])
@Index(['targetAccountId', 'createdAt'])
export class BuybackPoolBalanceLog {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'integer', nullable: true })
  sourceAccountId!: number | null;

  @Column({ type: 'integer', nullable: true })
  targetAccountId!: number | null;

  @Column({ type: 'varchar', length: 32 })
  type!: BuybackPoolBalanceLogType;

  @Column({ type: 'enum', enum: BuybackToken })
  token!: BuybackToken;

  @Column({ type: 'numeric', precision: 28, scale: 0 })
  amount!: string;

  @Column({ type: 'numeric', precision: 28, scale: 0 })
  balanceBefore!: string;

  @Column({ type: 'numeric', precision: 28, scale: 0 })
  balanceAfter!: string;

  @Column({ type: 'integer' })
  createdAt!: number;
}
