import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { DonationBurnLogType } from '../donation.enums';

@Entity()
@Index(['createdAt'])
export class DonationBurnLog {
  @PrimaryGeneratedColumn() id!: number;
  @Column({ type: 'integer', nullable: true }) roundId!: number | null;
  @Column({ type: 'varchar', length: 32 }) type!: DonationBurnLogType;
  @Column({ type: 'numeric', precision: 28, scale: 0 }) amount!: string;
  @Column({ type: 'numeric', precision: 28, scale: 0 }) pendingBefore!: string;
  @Column({ type: 'numeric', precision: 28, scale: 0 }) pendingAfter!: string;
  @Column({ type: 'integer' }) createdAt!: number;
}
