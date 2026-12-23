export enum DurationFormat {
  Long = 'long',
  Short = 'short',
  ShortCompact = 'short-compact',
  Clock = 'clock',
  Seconds = 'seconds',
  Hours = 'hours',
}

const HOUR_SECONDS = 3600;

const UNITS = [
  {
    symbol: 'y',
    name: 'year',
    seconds: 31_536_000,
  },
  {
    symbol: 'w',
    name: 'week',
    seconds: 604_800,
  },
  {
    symbol: 'd',
    name: 'day',
    seconds: 86_400,
  },
  {
    symbol: 'h',
    name: 'hour',
    seconds: HOUR_SECONDS,
  },
  {
    symbol: 'm',
    name: 'minute',
    seconds: 60,
  },
  {
    symbol: 's',
    name: 'second',
    seconds: 1,
  },
] as const;

const MONTH_SECONDS = 2_592_000;

const DURATION_PART =
  /(\d+(?:\.\d+)?)\s*(years?|y|months?|mo|weeks?|w|days?|d|hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)(?![a-z])/gi;

const unitSeconds = (unit: string): number => {
  const name = unit.toLowerCase();

  if (name.startsWith('mo')) {
    return MONTH_SECONDS;
  }

  return UNITS.find(({
    symbol,
  }) => name.startsWith(symbol))?.seconds ?? 0;
};

export const parseDuration = (text: string): number => {
  let seconds = 0;

  for (const [
    ,
    amount,
    unit,
  ] of text.matchAll(DURATION_PART)) {
    if (amount && unit) {
      seconds += Number(amount) * unitSeconds(unit);
    }
  }

  return Math.round(seconds);
};

const splitDuration = (seconds: number) => {
  let remaining = Math.abs(Math.round(seconds));

  return UNITS.map((unit) => {
    const count = Math.floor(remaining / unit.seconds);

    remaining -= count * unit.seconds;

    return {
      ...unit,
      count,
    };
  });
};

export const formatDuration = (seconds: number, format: DurationFormat): string => {
  if (format === DurationFormat.Seconds) {
    return String(Math.round(seconds));
  }

  if (format === DurationFormat.Hours) {
    return `${Math.trunc(seconds / HOUR_SECONDS)}h`;
  }

  const sign = seconds < 0 ? '-' : '';
  const parts = splitDuration(seconds);

  if (format === DurationFormat.Clock) {
    const firstHour = parts.findIndex(({
      symbol,
    }) => symbol === 'h');
    const first = parts.findIndex(({
      count,
    }) => count > 0);
    const shown = parts.slice(first === -1 ? firstHour + 1 : Math.min(first, firstHour + 1));

    return sign + shown.map(({
      count,
    }, index) => (index ? String(count).padStart(2, '0') : count)).join(':');
  }

  const used = parts.filter(({
    count,
  }) => count > 0);

  if (used.length === 0) {
    return format === DurationFormat.Long ? '0 seconds' : '0s';
  }

  if (format === DurationFormat.Long) {
    return sign + used.map(({
      count,
      name,
    }) => `${count} ${name}${count > 1 ? 's' : ''}`).join(' ');
  }

  return sign + used.map(({
    count,
    symbol,
  }) => `${count}${symbol}`).join(format === DurationFormat.Short ? ' ' : '');
};
