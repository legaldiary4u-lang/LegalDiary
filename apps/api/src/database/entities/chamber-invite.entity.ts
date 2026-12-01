import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { ChamberRole } from '../enums.js';
import { Chamber } from './chamber.entity.js';
import { id, text, timestamp } from './columns.js';
import { UuidEntity } from './uuid.entity.js';

/** A one-time invitation. Only the hash of its secret token is stored. */
@Entity()
@Index('ChamberInvite_tokenHash_key', ['tokenHash'], { unique: true })
@Index('ChamberInvite_chamberId_email_idx', ['chamberId', 'email'])
export class ChamberInvite extends UuidEntity {
  @Column(id) chamberId: string;
  @Column(text) email: string;
  @Column({ type: 'enum', enum: ChamberRole }) role: ChamberRole;
  @Column(text) tokenHash: string;
  @Column(id) invitedById: string;
  @Column(timestamp) expiresAt: Date;
  @Column({ ...timestamp, nullable: true }) acceptedAt: Date | null;
  @Column({ ...timestamp, nullable: true }) revokedAt: Date | null;

  @ManyToOne(() => Chamber, { onDelete: 'CASCADE', onUpdate: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'chamber_id', foreignKeyConstraintName: 'ChamberInvite_chamberId_fkey' })
  chamber: Relation<Chamber>;
}
