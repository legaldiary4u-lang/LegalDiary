import { BadRequestException } from '@nestjs/common';
import { IsISO8601, Matches } from 'class-validator';

/** Validates a date that exists, written "YYYY-MM-DD". */
export const IsCalendarDate = (name: string) => (target: object, key: string) => {
  Matches(/^\d{4}-\d{2}-\d{2}$/, { message: `${name} must be YYYY-MM-DD` })(target, key);
  IsISO8601({ strict: true }, { message: `${name} must be a real date` })(target, key);
};

const MAX_RANGE_DAYS = 366;
const startOf = (day: string) => Date.parse(`${day}T00:00:00.000Z`);

/** Refuses a "YYYY-MM-DD" range that runs backwards or is longer than a year. */
export function checkRange(from: string, to: string) {
  if (from > to) throw new BadRequestException('from must not be after to');
  if ((startOf(to) - startOf(from)) / 86_400_000 > MAX_RANGE_DAYS) throw new BadRequestException('Range too large');
}

/** Today's calendar date in India, as "YYYY-MM-DD" (the en-CA locale uses that format). */
export const todayInIndia = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
