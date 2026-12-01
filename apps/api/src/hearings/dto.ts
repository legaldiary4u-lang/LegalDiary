import { HearingSession, HearingStatus } from '../database/enums.js';
import { IsEnum, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateHearingDto {
  @IsUUID() caseId!: string;
  @Matches(DATE, { message: 'date must be YYYY-MM-DD' }) date!: string;
  @IsOptional() @IsEnum(HearingSession) session?: HearingSession;
  @IsOptional() @Matches(TIME, { message: 'time must be HH:mm' }) time?: string;
  @IsString() @MaxLength(200) court!: string;
  @IsOptional() @IsString() @MaxLength(100) courtroom?: string;
  @IsOptional() @IsString() @MaxLength(200) judge?: string;
  @IsOptional() @IsEnum(HearingStatus) status?: HearingStatus;
  @IsOptional() @IsUUID() assignedLawyerId?: string;
}

// Required columns: may be omitted but never null. Nullable ones (time, courtroom, judge): null clears.
const present = (key: string) => ValidateIf((o: Record<string, unknown>) => o[key] !== undefined);

export class UpdateHearingDto {
  @present('date') @Matches(DATE, { message: 'date must be YYYY-MM-DD' }) date?: string;
  @present('session') @IsEnum(HearingSession) session?: HearingSession;
  @IsOptional() @Matches(TIME, { message: 'time must be HH:mm' }) time?: string | null;
  @present('court') @IsString() @MinLength(1) @MaxLength(200) court?: string;
  @IsOptional() @IsString() @MaxLength(100) courtroom?: string | null;
  @IsOptional() @IsString() @MaxLength(200) judge?: string | null;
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
  @IsOptional() @Matches(DATE) date?: string;
  @IsOptional() @Matches(DATE) from?: string;
  @IsOptional() @Matches(DATE) to?: string;
}

export class CalendarQuery {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'month must be YYYY-MM' }) month!: string;
}
