import { Column, Entity, Index } from 'typeorm';
import { AuditAction } from '../enums.js';
import { id, optionalText, text } from './columns.js';
import { UuidEntity } from './uuid.entity.js';

/** Append-only. No foreign keys, so history survives deletes. */
@Entity()
@Index('AuditLog_entity_entityId_idx', ['entity', 'entityId'])
@Index('AuditLog_chamberId_createdAt_idx', ['chamberId', 'createdAt'])
@Index('AuditLog_hearingId_idx', ['hearingId'])
@Index('AuditLog_ownerUserId_createdAt_idx', ['ownerUserId', 'createdAt'])
export class AuditLog extends UuidEntity {
  @Column(text) entity: string;
  @Column(id) entityId: string;
  @Column(optionalText) hearingId: string | null;
  @Column(id) userId: string;
  @Column(optionalText) chamberId: string | null;
  @Column(optionalText) ownerUserId: string | null;
  @Column({ type: 'enum', enum: AuditAction }) action: AuditAction;
  @Column({ type: 'json', nullable: true }) before: object | null;
  @Column({ type: 'json', nullable: true }) after: object | null;
}
