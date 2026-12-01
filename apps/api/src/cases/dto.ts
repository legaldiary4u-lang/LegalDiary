import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

// No limit here is above what the database holds (191 characters).
export class CreateCaseDto {
  @IsString() @MinLength(1) @MaxLength(191) title!: string;
  @IsOptional() @IsString() @MaxLength(100) caseNumber?: string;
  @IsOptional() @IsString() @MaxLength(191) court?: string;
}
export class UpdateCaseDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(191) title?: string;
  @IsOptional() @IsString() @MaxLength(100) caseNumber?: string;
  @IsOptional() @IsString() @MaxLength(191) court?: string;
}
