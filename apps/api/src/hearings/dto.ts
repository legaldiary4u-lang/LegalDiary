import { IsCalendarDate } from '../common/dates.js';
import { HearingSession, HearingStatus } from '../database/enums.js';
import { IsEnum, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateHearingDto {
  @IsUUID() caseId!: string;
  @IsCalendarDate('date') date!: string;
  @IsOptional() @IsEnum(HearingSession) session?: HearingSession;
  @IsOptional() @Matches(TIME, { message: 'time must be HH:mm' }) time?: string;
  // No limit here is above what the database holds (191 characters).
  @IsString() @MaxLength(191) court!: string;
  @IsOptional() @IsString() @MaxLength(100) courtroom?: string;
  @IsOptional() @IsString() @MaxLength(191) judge?: string;
  @IsOptional() @IsEnum(HearingStatus) status?: HearingStatus;
  @IsOptional() @IsUUID() assignedLawyerId?: string;
}

// Required columns: may be omitted but never null. Nullable ones (time, courtroom, judge): null clears.
const present = (key: string) => ValidateIf((o: Record<string, unknown>) => o[key] !== undefined);

export class UpdateHearingDto {
  @present('date') @IsCalendarDate('date') date?: string;
  @present('session') @IsEnum(HearingSession) session?: HearingSession;
  @IsOptional() @Matches(TIME, { message: 'time must be HH:mm' }) time?: string | null;
  @present('court') @IsString() @MinLength(1) @MaxLength(191) court?: string;
  @IsOptional() @IsString() @MaxLength(100) courtroom?: string | null;
  @IsOptional() @IsString() @MaxLength(191) judge?: string | null;
  @present('status') @IsEnum(HearingStatus) status?: HearingStatus;
  @present('assignedLawyerId') @IsUUID() assignedLawyerId?: string;
}

export class DuplicateHearingDto {
  /** "personal" or "chamber:<uuid>", the same form as the X-Workspace header. */
  @IsString() @MaxLength(60) target!: string;
  /** Lawyer for the copy, in the target workspace. Needed when you cannot be assigned there. */
  @IsOptional() @IsUUID() assignedLawyerId?: string;
}

export class ListHearingsQuery {
  @IsOptional() @IsCalendarDate('date') date?: string;
  @IsOptional() @IsCalendarDate('from') from?: string;
  @IsOptional() @IsCalendarDate('to') to?: string;
}

export class CalendarQuery {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'month must be YYYY-MM' }) month!: string;
}
