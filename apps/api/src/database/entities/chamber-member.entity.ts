import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, type Relation } from 'typeorm';
import { ChamberRole } from '../enums.js';
import { BaseEntity } from './base.entity.js';
import { Chamber } from './chamber.entity.js';
import { id } from './columns.js';
import { User } from './user.entity.js';

@Entity()
@Index('ChamberMember_userId_idx', ['userId'])
export class ChamberMember extends BaseEntity {
  @PrimaryColumn({ ...id, primaryKeyConstraintName: 'PRIMARY' }) chamberId: string;
  @PrimaryColumn({ ...id, primaryKeyConstraintName: 'PRIMARY' }) userId: string;
  @Column({ type: 'enum', enum: ChamberRole }) role: ChamberRole;

  @ManyToOne(() => Chamber, { onDelete: 'CASCADE', onUpdate: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'chamber_id', foreignKeyConstraintName: 'ChamberMember_chamberId_fkey' })
  chamber: Relation<Chamber>;

  @ManyToOne(() => User, (u) => u.memberships, { onDelete: 'CASCADE', onUpdate: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'ChamberMember_userId_fkey' })
  user: Relation<User>;
}
