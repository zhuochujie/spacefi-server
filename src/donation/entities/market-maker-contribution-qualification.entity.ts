import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity()
export class MarketMakerContributionQualification {
  @PrimaryGeneratedColumn() id!: number;
  @Column({ unique: true }) accountId!: number;
  @Column({ type: 'numeric', precision: 28, scale: 0 })
  contributionPrice!: string;
  @Column({ type: 'integer' }) createdAt!: number;
}
