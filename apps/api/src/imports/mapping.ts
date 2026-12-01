import { normaliseText } from '../conflicts/overlap.js';

export const IMPORT_FIELDS = [
  'title', 'caseNumber', 'date', 'court', 'courtroom', 'judge', 'session', 'time', 'status', 'lawyerEmail',
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];
export const REQUIRED_FIELDS: readonly ImportField[] = ['title', 'date', 'court'];

/** Which column (counted from 0) holds each field. */
export type Mapping = Partial<Record<ImportField, number>>;

/** Column names recognised for each field, as `normaliseText` leaves them. */
const KNOWN: Record<ImportField, string[]> = {
  title: ['casetitle', 'title', 'case', 'casename', 'matter', 'mattertitle', 'parties'],
  caseNumber: ['casenumber', 'caseno', 'casenum', 'number'],
  date: ['date', 'hearingdate', 'dateofhearing', 'nextdate', 'nextdateofhearing', 'nexthearingdate'],
  court: ['court', 'courtname'],
  courtroom: ['courtroom', 'courtroomno', 'room', 'roomno', 'courtno', 'courtnumber'],
  judge: ['judge', 'judgename', 'coram', 'bench'],
  session: ['session'],
  time: ['time', 'hearingtime'],
  status: ['status', 'hearingstatus'],
  lawyerEmail: ['lawyeremail', 'assignedlawyeremail', 'assignedlawyer', 'lawyer', 'advocateemail', 'email'],
};

/** A starting point for the user to correct: columns matched to fields by their names. */
export function suggestMapping(headers: string[]): Mapping {
  const names = headers.map(normaliseText);
  const mapping: Mapping = {};
  const used = new Set<number>();
  for (const field of IMPORT_FIELDS) {
    // Earlier names in the list are the better match.
    for (const known of KNOWN[field]) {
      const column = names.findIndex((name, i) => name === known && !used.has(i));
      if (column >= 0) {
        mapping[field] = column;
        used.add(column);
        break;
      }
    }
  }
  return mapping;
}

/** What is wrong with a mapping sent by a client, if anything. `value` is untrusted. */
export function mappingProblems(value: object, columns: number): string[] {
  const entries = Object.entries(value as Record<string, unknown>);
  const problems: string[] = [];
  const used = new Set<unknown>();
  for (const [field, column] of entries) {
    if (!(IMPORT_FIELDS as readonly string[]).includes(field)) problems.push('mapping contains an unknown field');
    else if (!Number.isInteger(column) || (column as number) < 0 || (column as number) >= columns) problems.push(`mapping.${field} is not a column of this file`);
    else if (used.has(column)) problems.push(`mapping.${field} uses a column already mapped`);
    else used.add(column);
  }
  for (const field of REQUIRED_FIELDS) {
    if (!entries.some(([name]) => name === field)) problems.push(`Choose the column for ${field}`);
  }
  return problems;
}
