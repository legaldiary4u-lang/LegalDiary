import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { HearingSession, HearingStatus, WorkspaceType } from '../enums.js';
import { Case } from './case.entity.js';
import { id, optionalText, text } from './columns.js';
import { UuidEntity } from './uuid.entity.js';

@Entity()
@Index('Hearing_ownerUserId_date_idx', ['ownerUserId', 'date'])
@Index('Hearing_chamberId_date_idx', ['chamberId', 'date'])
@Index('Hearing_assignedLawyerId_date_idx', ['assignedLawyerId', 'date'])
export class Hearing extends UuidEntity {
  @Column(id) caseId: string;
  @Column({ type: 'enum', enum: WorkspaceType }) workspaceType: WorkspaceType;
  @Column(optionalText) ownerUserId: string | null;
  @Column(optionalText) chamberId: string | null;
  @Column(id) assignedLawyerId: string;
  /** Calendar date as "YYYY-MM-DD" — no time zone involved. */
  @Column({ type: 'date' }) date: string;
  @Column({ type: 'enum', enum: HearingSession, default: HearingSession.UNSPECIFIED }) session: HearingSession;
  @Column(optionalText) time: string | null; // "HH:mm"
  @Column(text) court: string;
  @Column(optionalText) courtroom: string | null;
  @Column(optionalText) judge: string | null;
  @Column({ type: 'enum', enum: HearingStatus, default: HearingStatus.SCHEDULED }) status: HearingStatus;
  @Column(id) createdById: string;
  @Column(id) updatedById: string;

  @ManyToOne(() => Case, { onDelete: 'CASCADE', onUpdate: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'case_id', foreignKeyConstraintName: 'Hearing_caseId_fkey' })
  case: Relation<Case>;
}
