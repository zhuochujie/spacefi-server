import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ContributionLogType } from '../contribution.enums';

@Entity()
@Index(['accountId', 'createdAt'])
export class ContributionLog {
  @PrimaryGeneratedColumn() id!: number;
  @Column() accountId!: number;
  @Column({ type: 'varchar', length: 48 }) type!: ContributionLogType;
  @Column({ type: 'numeric', precision: 28, scale: 0 }) amount!: string;
  @Column({ type: 'numeric', precision: 28, scale: 0 }) balanceBefore!: string;
  @Column({ type: 'numeric', precision: 28, scale: 0 }) balanceAfter!: string;
  @Column({ type: 'varchar', length: 32, nullable: true }) referenceType!:
    | string
    | null;
  @Column({ type: 'integer', nullable: true }) referenceId!: number | null;
  @Column({ type: 'integer' }) createdAt!: number;
}
