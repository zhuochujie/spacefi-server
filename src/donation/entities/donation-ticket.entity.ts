import { Column, Entity, Index, PrimaryGeneratedColumn, Unique } from 'typeorm';

@Entity()
@Unique(['roundId', 'ticketNumber'])
@Index(['roundId', 'id'])
@Index(['accountId', 'createdAt'])
export class DonationTicket {
  @PrimaryGeneratedColumn() id!: number;
  @Column() roundId!: number;
  @Column() accountId!: number;
  @Column({ type: 'varchar', length: 8 }) ticketNumber!: string;
  @Column({ type: 'numeric', precision: 28, scale: 0 }) price!: string;
  @Column({ type: 'integer' }) createdAt!: number;
}
