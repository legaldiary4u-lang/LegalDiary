import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateCaseDto {
  @IsString() @MinLength(1) @MaxLength(300) title!: string;
  @IsOptional() @IsString() @MaxLength(100) caseNumber?: string;
  @IsOptional() @IsString() @MaxLength(200) court?: string;
}
export class UpdateCaseDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(300) title?: string;
  @IsOptional() @IsString() @MaxLength(100) caseNumber?: string;
  @IsOptional() @IsString() @MaxLength(200) court?: string;
}
