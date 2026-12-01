import { createHash } from 'node:crypto';
import { normaliseText } from '../conflicts/overlap.js';
import type { ImportRow } from './validate.js';

/** Case numbers keep their breaks: "1/12" and "11/2" are different cases. */
const numberKey = (value: string) => value.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean).join(' ');

/** The identity of a hearing in an import file: the same row imported again gets the same key. */
export function importKey({ caseNumber, title, date, court, session, time }: ImportRow): string {
  const matter = caseNumber ? ['number', numberKey(caseNumber)] : ['title', normaliseText(title)];
  return createHash('sha256').update(JSON.stringify([...matter, date, normaliseText(court), session, time ?? ''])).digest('hex');
}
