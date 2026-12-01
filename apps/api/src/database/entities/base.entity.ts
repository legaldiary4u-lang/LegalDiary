import { CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { createdAt, updatedAt } from './columns.js';

/** Timestamps shared by every entity. Not to be confused with TypeORM's own `BaseEntity`. */
export abstract class BaseEntity {
  @CreateDateColumn(createdAt) createdAt: Date;
  @UpdateDateColumn(updatedAt) updatedAt: Date;
}
