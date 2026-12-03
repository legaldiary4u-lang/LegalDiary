import { Transform } from 'class-transformer';
import { IsEmail, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { ChamberRole } from '../database/enums.js';

const trim = () => Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value));

export class CreateChamberDto {
  @trim() @IsString() @MinLength(1) @MaxLength(120) name!: string;
}
export class RenameChamberDto extends CreateChamberDto {}
export class CreateInviteDto {
  @trim() @IsEmail() @MaxLength(191) email!: string;
  @IsEnum(ChamberRole) role!: ChamberRole;
}
export class InviteTokenDto {
  @IsString() @MinLength(1) @MaxLength(100) token!: string;
}
export class ChangeRoleDto {
  @IsEnum(ChamberRole) role!: ChamberRole;
  /** Takes over upcoming hearings when the new role cannot be assigned them. */
  @IsOptional() @IsUUID() reassignTo?: string;
}
export class RemoveMemberQuery {
  @IsOptional() @IsUUID() reassignTo?: string;
}
