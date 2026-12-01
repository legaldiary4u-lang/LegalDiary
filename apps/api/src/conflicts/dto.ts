import { IsEnum, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { IsCalendarDate } from '../common/dates.js';
import { HearingSession } from '../database/enums.js';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class ConflictsQuery {
  @IsCalendarDate('from') from!: string;
  @IsCalendarDate('to') to!: string;
}

/** A hearing that has not been saved yet. */
export class CheckConflictDto {
  @IsCalendarDate('date') date!: string;
  @IsOptional() @IsEnum(HearingSession) session?: HearingSession;
  @IsOptional() @Matches(TIME, { message: 'time must be HH:mm' }) time?: string | null;
  @IsString() @MinLength(1) @MaxLength(191) court!: string;
  @IsOptional() @IsUUID() assignedLawyerId?: string;
  /** The hearing being edited, so that it does not clash with its saved self. */
  @IsOptional() @IsUUID() excludeHearingId?: string;
}
