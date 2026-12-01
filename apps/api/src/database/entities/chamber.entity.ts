import { Column, Entity } from 'typeorm';
import { id, text } from './columns.js';
import { UuidEntity } from './uuid.entity.js';

@Entity()
export class Chamber extends UuidEntity {
  @Column(text) name: string;
  @Column(id) adminUserId: string;
}
