import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity()
export class DonationState {
  @PrimaryColumn({ default: 1 }) id!: number;
  @Column({ type: 'numeric', precision: 28, scale: 0, default: 0 })
  pendingBurnSpace!: string;
  @Column({ type: 'numeric', precision: 28, scale: 0, default: 0 })
  totalProcessedBurnSpace!: string;
  @Column({ type: 'integer', default: 0 }) updatedAt!: number;
}
