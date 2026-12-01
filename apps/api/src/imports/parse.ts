import { parse } from 'csv-parse/sync';
import { readSheet } from 'read-excel-file/node';
import { tooLarge, unreadable } from './errors.js';
import { boundedXlsx } from './xlsx-guard.js';

export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_ROWS = 1000;
export const MAX_COLUMNS = 50;

export type Cell = string | number | boolean | Date | null;

export interface Table {
  headers: string[];
  /** Data rows that are not blank. `number` is the row's number in a spreadsheet, the header usually being 1. */
  rows: { number: number; cells: Cell[] }[];
}

const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const OLD_EXCEL = Buffer.from([0xd0, 0xcf, 0x11, 0xe0]);
const blank = (cell: Cell | undefined) => cell === null || cell === undefined || (typeof cell === 'string' && !cell.trim());

/** Reads a CSV file, or the first sheet of an XLSX file. The kind is told by the content, not the name. */
export async function parseFile(file: Buffer): Promise<Table> {
  if (file.length > MAX_FILE_BYTES) throw tooLarge('The file is larger than 2 MB');
  if (file.subarray(0, 4).equals(OLD_EXCEL)) throw unreadable('Old .xls files are not supported. Save it as .xlsx or CSV.');
  return toTable(file.subarray(0, 4).equals(ZIP) ? await readXlsx(file) : readCsv(file));
}

async function readXlsx(file: Buffer): Promise<Cell[][]> {
  const checked = boundedXlsx(file);
  try {
    return (await readSheet(checked)) as Cell[][];
  } catch {
    throw unreadable();
  }
}

function readCsv(file: Buffer): Cell[][] {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(file);
  } catch {
    throw unreadable('The file is not UTF-8 text. In Excel, save it as "CSV UTF-8".');
  }
  if (text.includes('\0')) throw unreadable();
  try {
    return parse(text, { delimiter: delimiterOf(text), relax_column_count: true }) as string[][];
  } catch {
    throw unreadable('The CSV file could not be read. Check for a quotation mark that is not closed.');
  }
}

/** The separator that splits the header line into the most columns: comma, semicolon or tab. */
function delimiterOf(text: string): string {
  const columns = (delimiter: string) => {
    try {
      const [header] = parse(text, { delimiter, to: 1, relax_column_count: true, skip_records_with_empty_values: true }) as string[][];
      return header?.length ?? 0;
    } catch {
      return 0;
    }
  };
  return [',', ';', '\t'].reduce((best, next) => (columns(next) > columns(best) ? next : best));
}

/** The first row with anything in it names the columns. */
function toTable(grid: Cell[][]): Table {
  const first = grid.findIndex((row) => row.some((cell) => !blank(cell)));
  if (first < 0) throw unreadable('The file is empty');
  const rows = grid.slice(first + 1)
    .map((cells, i) => ({ number: first + i + 2, cells }))
    .filter((row) => row.cells.some((cell) => !blank(cell)));
  if (!rows.length) throw unreadable('The file has column names but no rows');
  if (rows.length > MAX_ROWS) throw tooLarge(`The file has more than ${MAX_ROWS} rows. Split it and import each part.`);

  const width = [grid[first], ...rows.map((r) => r.cells)]
    .reduce((widest, cells) => Math.max(widest, cells.findLastIndex((cell) => !blank(cell)) + 1), 0);
  if (width > MAX_COLUMNS) throw tooLarge(`The file has more than ${MAX_COLUMNS} columns`);
  const headers = Array.from({ length: width }, (_, i) => String(grid[first][i] ?? '').trim().slice(0, 100));
  return { headers, rows };
}
