import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { DonationRoundStatus } from '../donation.enums';

@Entity()
@Index(['status', 'scheduledAt'])
export class DonationRound {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ unique: true })
  roundNo!: string;

  @Column({ type: 'varchar', length: 32 })
  status!: DonationRoundStatus;

  @Column({ type: 'integer' }) startAt!: number;
  @Column({ type: 'integer' }) scheduledAt!: number;
  @Column({ type: 'integer', nullable: true }) settledAt!: number | null;
  @Column({ type: 'numeric', precision: 28, scale: 0 }) ticketPrice!: string;
  @Column({ type: 'integer' }) minTicketCount!: number;
  @Column({ type: 'integer' }) minParticipantCount!: number;
  @Column({ type: 'integer' }) intervalSeconds!: number;
  @Column({ type: 'integer' }) rewardBp!: number;
  @Column({ type: 'integer', default: 0 }) ticketCount!: number;
  @Column({ type: 'integer', default: 0 }) participantCount!: number;
  @Column({ type: 'numeric', precision: 28, scale: 0, default: 0 })
  totalSpaceAmount!: string;
  @Column({ type: 'integer', nullable: true }) selectedTicketId!: number | null;
  @Column({ type: 'varchar', length: 8, nullable: true })
  selectedTicketNumber!: string | null;
  @Column({ type: 'integer', nullable: true }) selectedAccountId!:
    | number
    | null;
  @Column({ type: 'numeric', precision: 28, scale: 0, default: 0 })
  rewardAmount!: string;
  @Column({ type: 'numeric', precision: 28, scale: 0, default: 0 })
  burnAmount!: string;
  @Column({ type: 'varchar', length: 32, nullable: true }) randomValue!:
    | string
    | null;
  @Column({ type: 'integer', nullable: true }) selectedIndex!: number | null;
  @Column({ type: 'integer', array: true, nullable: true })
  drawExcludedAccountIds!: number[] | null;
  @Column({ type: 'varchar', length: 42, nullable: true })
  winnerAddress!: string | null;
  @Column({ type: 'integer' }) createdAt!: number;
  @Column({ type: 'integer' }) updatedAt!: number;
}
