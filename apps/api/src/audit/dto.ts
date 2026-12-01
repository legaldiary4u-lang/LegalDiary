import { IsOptional, IsUUID } from 'class-validator';

export class ActivityQuery {
  /** The id of the last entry already shown. */
  @IsOptional() @IsUUID() after?: string;
}
