import { isEmail, isISO8601 } from 'class-validator';
import { HearingSession, HearingStatus } from '../database/enums.js';
import { IMPORT_FIELDS, type ImportField, type Mapping } from './mapping.js';
import type { Cell } from './parse.js';

export const DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];

/** A file row that can become a hearing. */
export interface ImportRow {
  title: string; caseNumber: string | null; date: string; court: string; courtroom: string | null; judge: string | null;
  session: HearingSession; time: string | null; status: HearingStatus; lawyerEmail: string | null;
}

/** The same limits as the API's own forms, none above what the database holds. */
const MAX_LENGTH = { title: 191, caseNumber: 100, court: 191, courtroom: 100, judge: 191 } as const;
const LABEL: Record<ImportField, string> = {
  title: 'Case title', caseNumber: 'Case number', date: 'Date', court: 'Court', courtroom: 'Courtroom', judge: 'Judge',
  session: 'Session', time: 'Time', status: 'Status', lawyerEmail: 'Lawyer email',
};
const SESSIONS: Record<string, HearingSession> = {
  morning: 'MORNING', am: 'MORNING', forenoon: 'MORNING', afternoon: 'AFTERNOON', pm: 'AFTERNOON', any: 'UNSPECIFIED', unspecified: 'UNSPECIFIED',
};
// Spreadsheet applications store a time without a date as a moment on 30 December 1899.
const isTimeOnly = (value: Date) => value.getUTCFullYear() < 1900;
const pad = (n: number | string) => String(n).padStart(2, '0');
const shown = (text: string) => `“${text.length > 40 ? `${text.slice(0, 40)}…` : text}”`;

/** A value in the file that cannot be used. */
class Invalid extends Error {}

function readText(cell: Cell): string {
  if (cell instanceof Date) throw new Invalid('is formatted as a date; format the cell as text');
  return cell === null ? '' : String(cell).replace(/\s*[\r\n]+\s*/g, ' ').trim();
}

const asWritten = (cell: Cell) => (cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell));

export function readDate(cell: Cell, format: DateFormat): string {
  let iso: string;
  if (cell instanceof Date) {
    if (isTimeOnly(cell)) throw new Invalid('holds a time, not a date');
    iso = cell.toISOString().slice(0, 10);
  } else if (typeof cell === 'number') {
    throw new Invalid('is a plain number; format the cell as a date');
  } else {
    const text = readText(cell);
    const yearFirst = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text);
    const yearLast = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(text);
    // A date that starts with the year is unambiguous, whatever format was chosen.
    if (yearFirst) iso = `${yearFirst[1]}-${pad(yearFirst[2])}-${pad(yearFirst[3])}`;
    else if (yearLast && format !== 'YYYY-MM-DD') {
      const [day, month] = format === 'DD/MM/YYYY' ? [yearLast[1], yearLast[2]] : [yearLast[2], yearLast[1]];
      iso = `${yearLast[3]}-${pad(month)}-${pad(day)}`;
    } else throw new Invalid(`${shown(text)} is not in the ${format} form with a four-digit year`);
  }
  if (!isISO8601(iso, { strict: true }) || iso < '1900') throw new Invalid(`${shown(asWritten(cell))} is not a real date (expected ${format})`);
  return iso;
}

export function readTime(cell: Cell): string | null {
  let minutes: number;
  if (cell instanceof Date) {
    minutes = Math.round((cell.getUTCHours() * 3_600_000 + cell.getUTCMinutes() * 60_000 + cell.getUTCSeconds() * 1000) / 60_000);
  } else if (typeof cell === 'number') {
    // An unformatted time is a fraction of a day.
    if (cell < 0 || cell >= 1) throw new Invalid(`${shown(String(cell))} is not a time`);
    minutes = Math.round(cell * 1440);
  } else {
    const text = readText(cell);
    if (!text) return null;
    const match = /^(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([ap])?\.?(m)?\.?$/i.exec(text);
    const [, hours, mins, half, m] = match ?? [];
    const twelve = Boolean(half);
    if (!match || Boolean(half) !== Boolean(m) || Number(mins) > 59 || (twelve ? Number(hours) < 1 || Number(hours) > 12 : Number(hours) > 23)) {
      throw new Invalid(`${shown(text)} is not a time such as 14:30 or 2:30 PM`);
    }
    const hour = twelve ? (Number(hours) % 12) + (half.toLowerCase() === 'p' ? 12 : 0) : Number(hours);
    minutes = hour * 60 + Number(mins);
  }
  const bounded = Math.min(minutes, 1439);
  return `${pad(Math.floor(bounded / 60))}:${pad(bounded % 60)}`;
}

/** Checks one data row, reporting everything wrong with it at once. */
export function validateRow(cells: Cell[], mapping: Mapping, format: DateFormat): { row: Partial<ImportRow>; errors: string[] } {
  const errors: string[] = [];
  const row: Partial<ImportRow> = {};
  const cellFor = (field: ImportField) => (mapping[field] === undefined ? null : (cells[mapping[field]] ?? null));
  const empty = (cell: Cell) => cell === null || (typeof cell === 'string' && !cell.trim());

  const text = (field: keyof typeof MAX_LENGTH) => {
    const value = readText(cellFor(field));
    // Counted in characters, as the database counts them.
    if (Array.from(value).length > MAX_LENGTH[field]) throw new Invalid(`is longer than ${MAX_LENGTH[field]} characters`);
    return value;
  };
  const choice = <T,>(field: ImportField, choices: Record<string, T>, fallback: T, expected: string) => {
    const value = readText(cellFor(field));
    if (!value) return fallback;
    const key = value.toLowerCase();
    if (!Object.hasOwn(choices, key)) throw new Invalid(`${shown(value)} is not one of ${expected}`);
    return choices[key];
  };
  const statuses = Object.fromEntries([...Object.values(HearingStatus).map((s) => [s.toLowerCase(), s]), ['canceled', 'CANCELLED']]) as Record<string, HearingStatus>;

  const readers: { [F in ImportField]: () => ImportRow[F] } = {
    title: () => text('title'),
    caseNumber: () => text('caseNumber') || null,
    date: () => {
      if (empty(cellFor('date'))) throw new Invalid('is missing');
      return readDate(cellFor('date'), format);
    },
    court: () => text('court'),
    courtroom: () => text('courtroom') || null,
    judge: () => text('judge') || null,
    session: () => choice('session', SESSIONS, 'UNSPECIFIED', 'Morning, Afternoon or Any'),
    time: () => readTime(cellFor('time')),
    status: () => choice('status', statuses, 'SCHEDULED', 'Scheduled, Heard, Adjourned or Cancelled'),
    lawyerEmail: () => {
      const value = readText(cellFor('lawyerEmail')).toLowerCase();
      if (value && !isEmail(value)) throw new Invalid(`${shown(value)} is not an email address`);
      return value || null;
    },
  };
  for (const field of IMPORT_FIELDS) {
    try {
      const value = readers[field]();
      if (value === '') throw new Invalid('is missing');
      Object.assign(row, { [field]: value });
    } catch (error) {
      if (!(error instanceof Invalid)) throw error;
      errors.push(`${LABEL[field]} ${error.message}`);
    }
  }
  return { row, errors };
}
