// The figures of a view as a table for a spreadsheet: every row names whom it counts and carries its sample size and the
// range of its stay rate. A place with too few people has its row too, with the count and no rate.
import { OUTCOMES, thinOf } from './readings.js';

const cell = (value) => { const text = String(value ?? ''); return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; };
export function csvOf(reading) {
  const line = ({ origin, place, field, stay, shares, n, ci }) => [origin.name, place.name, place.institution, field, stay.max >= 99 ? `${stay.min}+` : `${stay.min}–${stay.max}`,
    ...OUTCOMES.map((o) => shares?.[o]), n, ...(ci || ['', ''])].map(cell).join(',');
  const head = 'Origin,Destination,Institution,Field,Years abroad,Stayed,Both countries,Returned,Moved on,Sample size,Stayed: range from,Stayed: range to';
  // An institution's four outcomes are four figures of the same row.
  return [...new Set([head, ...[...reading.figures, ...thinOf(reading)].map(line)])].join('\n') + '\n';
}
