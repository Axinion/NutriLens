import { describe, expect, it } from 'vitest';
import {
  formatDate,
  isLocalDate,
  localDate,
  moveDate,
  parseLocalDate,
} from './dates';

describe('local calendar dates', () => {
  it.each([
    '2026-03-08',
    '2026-11-01',
    '2024-02-29',
    '1900-01-01',
    '2100-12-31',
  ])('accepts %s', (value) => {
    expect(isLocalDate(value)).toBe(true);
    expect(localDate(parseLocalDate(value))).toBe(value);
  });
  it.each([
    '2026-02-29',
    '2026-13-01',
    '2026-04-31',
    '2026-01-00',
    '1899-12-31',
    '2101-01-01',
    '2026-1-01',
    '',
    'not a date',
  ])('rejects %s', (value) => {
    expect(isLocalDate(value)).toBe(false);
    expect(() => parseLocalDate(value)).toThrow();
  });
  it.each([
    ['2026-03-07', 1, '2026-03-08'],
    ['2026-03-08', 1, '2026-03-09'],
    ['2026-11-01', 1, '2026-11-02'],
    ['2026-11-01', -1, '2026-10-31'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2024-03-01', -1, '2024-02-29'],
  ])('moves %s by %s calendar day(s)', (value, count, expected) => {
    expect(moveDate(value, count)).toBe(expected);
  });
  it('uses local calendar fields near midnight', () => {
    expect(localDate(new Date(2026, 0, 1, 0, 1))).toBe('2026-01-01');
    expect(localDate(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
    expect(formatDate('2026-12-16')).toBe('December 16, 2026');
  });
});
