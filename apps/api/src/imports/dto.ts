import { Transform } from 'class-transformer';
import { IsIn, IsObject, IsOptional, IsUUID, Matches } from 'class-validator';
import { DATE_FORMATS, type DateFormat } from './validate.js';

/** A file upload sends every field as text, so the mapping arrives as JSON. */
const fromJson = () => Transform(({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value) as unknown; } catch { return value; }
});

export class ImportOptionsDto {
  /** Field name to column number, counted from 0, e.g. {"title":0,"date":1,"court":2}. Checked against the file. */
  @fromJson() @IsObject({ message: 'mapping must be a JSON object' }) mapping!: object;
  @IsOptional() @IsIn(DATE_FORMATS) dateFormat?: DateFormat;
  /** Chamber only: the lawyer for rows that name none. */
  @IsOptional() @IsUUID() defaultLawyerId?: string;
}

export class CommitImportDto extends ImportOptionsDto {
  /** From the dry run of this file with these options. */
  @Matches(/^[0-9a-f]{64}$/, { message: 'Run the dry run first' }) token!: string;
}
