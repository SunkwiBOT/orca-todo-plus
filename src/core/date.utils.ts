import { escapeRegExp } from './text.utils.ts';

enum DateField {
  Year = 'year',
  Month = 'month',
  Day = 'day',
  Hours = 'hours',
  HalfDayHours = 'halfDayHours',
  Minutes = 'minutes',
  Seconds = 'seconds',
  HalfDay = 'halfDay',
}

type DateTokenType = {
  field: DateField;
  pattern: string;
  format: (date: Date) => string;
};

const DATE_TOKEN = /\[([^\]]*)\]|YYYY|YY|MM|M|DD|D|HH|H|hh|h|mm|m|ss|[sAa]/g;
const TWO_DIGITS = String.raw`\d{2}`;
const ONE_OR_TWO_DIGITS = String.raw`\d{1,2}`;
const HALF_DAY = '[aApP][mM]';
const CURRENT_CENTURY = 2000;

const pad = (value: number): string => String(value).padStart(2, '0');

const getHalfDayHours = (date: Date): number => date.getHours() % 12 || 12;

const TOKENS: Record<string, DateTokenType> = {
  YYYY: {
    field: DateField.Year,
    pattern: String.raw`\d{4}`,
    format: (date) => String(date.getFullYear()),
  },
  YY: {
    field: DateField.Year,
    pattern: TWO_DIGITS,
    format: (date) => pad(date.getFullYear() % 100),
  },
  MM: {
    field: DateField.Month,
    pattern: TWO_DIGITS,
    format: (date) => pad(date.getMonth() + 1),
  },
  M: {
    field: DateField.Month,
    pattern: ONE_OR_TWO_DIGITS,
    format: (date) => String(date.getMonth() + 1),
  },
  DD: {
    field: DateField.Day,
    pattern: TWO_DIGITS,
    format: (date) => pad(date.getDate()),
  },
  D: {
    field: DateField.Day,
    pattern: ONE_OR_TWO_DIGITS,
    format: (date) => String(date.getDate()),
  },
  HH: {
    field: DateField.Hours,
    pattern: TWO_DIGITS,
    format: (date) => pad(date.getHours()),
  },
  H: {
    field: DateField.Hours,
    pattern: ONE_OR_TWO_DIGITS,
    format: (date) => String(date.getHours()),
  },
  hh: {
    field: DateField.HalfDayHours,
    pattern: TWO_DIGITS,
    format: (date) => pad(getHalfDayHours(date)),
  },
  h: {
    field: DateField.HalfDayHours,
    pattern: ONE_OR_TWO_DIGITS,
    format: (date) => String(getHalfDayHours(date)),
  },
  mm: {
    field: DateField.Minutes,
    pattern: TWO_DIGITS,
    format: (date) => pad(date.getMinutes()),
  },
  m: {
    field: DateField.Minutes,
    pattern: ONE_OR_TWO_DIGITS,
    format: (date) => String(date.getMinutes()),
  },
  ss: {
    field: DateField.Seconds,
    pattern: TWO_DIGITS,
    format: (date) => pad(date.getSeconds()),
  },
  s: {
    field: DateField.Seconds,
    pattern: ONE_OR_TWO_DIGITS,
    format: (date) => String(date.getSeconds()),
  },
  A: {
    field: DateField.HalfDay,
    pattern: HALF_DAY,
    format: (date) => (date.getHours() < 12 ? 'AM' : 'PM'),
  },
  a: {
    field: DateField.HalfDay,
    pattern: HALF_DAY,
    format: (date) => (date.getHours() < 12 ? 'am' : 'pm'),
  },
};

export const formatDate = (date: Date, format: string): string =>
  format.replace(DATE_TOKEN, (token, literal: string | undefined) => literal ?? TOKENS[token]?.format(date) ?? token);

const createDateReader = (format: string): {
  pattern: RegExp;
  fields: DateField[];
} => {
  const fields: DateField[] = [];

  let source = '';
  let position = 0;

  for (const {
    0: token,
    1: literal,
    index,
  } of format.matchAll(DATE_TOKEN)) {
    const definition = TOKENS[token];

    source += escapeRegExp(format.slice(position, index));
    position = index + token.length;

    if (definition) {
      source += `(${definition.pattern})`;
      fields.push(definition.field);
    } else {
      source += escapeRegExp(literal ?? token);
    }
  }

  return {
    pattern: new RegExp(`^${source}${escapeRegExp(format.slice(position))}$`),
    fields,
  };
};

export const parseDate = (text: string, format: string): Date | null => {
  const {
    pattern,
    fields,
  } = createDateReader(format);
  const match = pattern.exec(text.trim());

  if (!match) {
    return null;
  }

  const values = new Map(fields.map((field, index) => [
    field,
    match[index + 1] ?? '',
  ]));
  const read = (field: DateField, fallback: number): number => Number(values.get(field) ?? fallback);
  const year = read(DateField.Year, Number.NaN);
  const month = read(DateField.Month, 1);
  const day = read(DateField.Day, 1);
  const isAfternoon = values.get(DateField.HalfDay)?.toLowerCase() === 'pm';

  const hours = values.has(DateField.HalfDayHours)
    ? (read(DateField.HalfDayHours, 0) % 12) + (isAfternoon ? 12 : 0)
    : read(DateField.Hours, 0);

  const date = new Date(
    year < 100 ? CURRENT_CENTURY + year : year,
    month - 1,
    day,
    hours,
    read(DateField.Minutes, 0),
    read(DateField.Seconds, 0),
  );

  return date.getMonth() === month - 1 && date.getDate() === day ? date : null;
};
