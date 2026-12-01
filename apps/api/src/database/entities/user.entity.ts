import { Column, Entity, Index, OneToMany, type Relation } from 'typeorm';
import { SubscriptionTier } from '../enums.js';
import { ChamberMember } from './chamber-member.entity.js';
import { text } from './columns.js';
import { UuidEntity } from './uuid.entity.js';

@Entity()
@Index('User_email_key', ['email'], { unique: true })
export class User extends UuidEntity {
  @Column(text) name: string;
  @Column(text) email: string;
  @Column(text) passwordHash: string;
  @Column({ type: 'enum', enum: SubscriptionTier, default: SubscriptionTier.FREE }) subscriptionTier: SubscriptionTier;
  @Column({ type: 'int', default: 0 }) aiUsageCount: number;

  @OneToMany(() => ChamberMember, (m) => m.user) memberships: Relation<ChamberMember[]>;
}
