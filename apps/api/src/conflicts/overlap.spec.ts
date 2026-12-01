import { clash, halfDayOf, normaliseText, type Booking } from './overlap.js';

const on = (court: string, extra: Partial<Booking> = {}): Booking => ({ date: '2099-06-01', court, ...extra });

describe('half day of a booking', () => {
  it.each([
    [{ time: '00:00' }, 'MORNING'],
    [{ time: '10:30' }, 'MORNING'],
    [{ time: '13:29' }, 'MORNING'],
    [{ time: '13:30' }, 'AFTERNOON'],
    [{ time: '23:59' }, 'AFTERNOON'],
    [{ session: 'MORNING' as const }, 'MORNING'],
    [{ session: 'AFTERNOON' as const }, 'AFTERNOON'],
    // A time wins over a session that disagrees with it.
    [{ session: 'MORNING' as const, time: '15:00' }, 'AFTERNOON'],
    [{ session: 'AFTERNOON' as const, time: '10:00' }, 'MORNING'],
    [{ session: 'UNSPECIFIED' as const, time: null }, null],
    [{}, null],
  ])('%o is %s', (booking, expected) => {
    expect(halfDayOf(booking)).toBe(expected);
  });
});

describe('clash between two bookings of one lawyer', () => {
  const MORNING = { session: 'MORNING' as const };
  const AFTERNOON = { session: 'AFTERNOON' as const };
  const ANY = { session: 'UNSPECIFIED' as const };

  it.each([
    [MORNING, MORNING, 'CONFIRMED'],
    [AFTERNOON, AFTERNOON, 'CONFIRMED'],
    [MORNING, AFTERNOON, null],
    [ANY, MORNING, 'POSSIBLE'],
    [ANY, AFTERNOON, 'POSSIBLE'],
    [ANY, ANY, 'POSSIBLE'],
    [{ time: '10:30' }, { time: '12:45' }, 'CONFIRMED'],
    [{ time: '13:00' }, { time: '14:00' }, null],
    [{ time: '10:30' }, MORNING, 'CONFIRMED'],
    [{ time: '14:15' }, MORNING, null],
    [{ time: '10:30' }, ANY, 'POSSIBLE'],
  ])('%o and %o: %s, either way round', (a, b, expected) => {
    expect(clash(on('Delhi HC', a), on('Saket Court', b))).toBe(expected);
    expect(clash(on('Saket Court', b), on('Delhi HC', a))).toBe(expected);
  });

  it('needs the same date', () => {
    expect(clash(on('A', MORNING), { ...on('B', MORNING), date: '2099-06-02' })).toBeNull();
  });

  it.each(['delhi hc', '  Delhi   HC ', 'Delhi H.C.', 'DELHI-HC'])('treats "%s" as the same court as "Delhi HC"', (court) => {
    expect(clash(on('Delhi HC', MORNING), on(court, MORNING))).toBeNull();
  });

  it('does not guess that an abbreviation and a full name are one court', () => {
    expect(clash(on('Delhi HC', MORNING), on('Delhi High Court', MORNING))).toBe('CONFIRMED');
  });

  it('ignores the courtroom, which is not part of a booking', () => {
    expect(clash(on('Delhi HC'), on('Delhi HC'))).toBeNull();
  });

  it('keeps the vowel signs of Indian scripts', () => {
    expect(normaliseText('दिल्ली')).not.toBe(normaliseText('दल्ल'));
  });

  it('keeps names that are only punctuation apart', () => {
    expect(normaliseText('-')).not.toBe(normaliseText('?'));
  });
});
