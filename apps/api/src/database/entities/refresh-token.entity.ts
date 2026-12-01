import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { id, optionalText, text, timestamp } from './columns.js';
import { User } from './user.entity.js';
import { UuidEntity } from './uuid.entity.js';

@Entity()
@Index('RefreshToken_tokenHash_key', ['tokenHash'], { unique: true })
@Index('RefreshToken_userId_idx', ['userId'])
@Index('RefreshToken_familyId_idx', ['familyId'])
export class RefreshToken extends UuidEntity {
  @Column(id) userId: string;
  @Column(id) familyId: string;
  @Column(text) tokenHash: string;
  @Column(timestamp) expiresAt: Date;
  @Column({ ...timestamp, nullable: true }) revokedAt: Date | null;
  @Column(optionalText) replacedBy: string | null;

  @ManyToOne(() => User, { onDelete: 'CASCADE', onUpdate: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'RefreshToken_userId_fkey' })
  user: Relation<User>;
}
