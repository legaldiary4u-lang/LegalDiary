import { Column, Entity, Index } from 'typeorm';
import { WorkspaceType } from '../enums.js';
import { id, optionalText, text } from './columns.js';
import { UuidEntity } from './uuid.entity.js';

/** Exactly one of ownerUserId / chamberId is set (CHECK constraint in the migration). */
@Entity()
@Index('Case_ownerUserId_idx', ['ownerUserId'])
@Index('Case_chamberId_idx', ['chamberId'])
export class Case extends UuidEntity {
  @Column({ type: 'enum', enum: WorkspaceType }) workspaceType: WorkspaceType;
  @Column(optionalText) ownerUserId: string | null;
  @Column(optionalText) chamberId: string | null;
  @Column(text) title: string;
  @Column(optionalText) caseNumber: string | null;
  @Column(optionalText) court: string | null;
  @Column(id) createdById: string;
  @Column(id) updatedById: string;
}
