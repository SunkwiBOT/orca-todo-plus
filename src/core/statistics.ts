import {
  formatDuration,
  parseDuration,
  type DurationFormat,
} from './duration.utils.ts';
import {
  LineKind,
  TagName,
  isArchive,
  type LineType,
} from './line.ts';
import type { SettingsType } from './settings.ts';

type TotalsType = {
  comments: number;
  projects: number;
  tags: number;
  pending: number;
  done: number;
  cancelled: number;
  estimated: number;
  estimatedTotal: number;
  lasted: number;
  wasted: number;
};

export type StatisticsType = {
  file: TotalsType;
  projects: Map<number, TotalsType>;
};

const TOKEN_PATTERN = /\[([a-z-]+)\]/g;

const createTotals = (): TotalsType => ({
  comments: 0,
  projects: 0,
  tags: 0,
  pending: 0,
  done: 0,
  cancelled: 0,
  estimated: 0,
  estimatedTotal: 0,
  lasted: 0,
  wasted: 0,
});

export const getEstimate = ({
  tags,
}: LineType): number =>
  tags.reduce((seconds, {
    name,
    value,
  }) => {
    if (name === TagName.Estimate) {
      return seconds + parseDuration(value ?? '');
    }

    return /^\d/.test(name) ? seconds + parseDuration(name) : seconds;
  }, 0);

const getElapsed = ({
  tags,
}: LineType, tagName: TagName): number =>
  tags.reduce((seconds, {
    name,
    value,
  }) => (name === tagName ? seconds + parseDuration(value ?? '') : seconds), 0);

const countLine = (line: LineType): TotalsType => {
  const estimate = getEstimate(line);

  return {
    comments: Number(line.kind === LineKind.Note),
    projects: Number(line.kind === LineKind.Project),
    tags: line.tags.length,
    pending: Number(line.kind === LineKind.Pending),
    done: Number(line.kind === LineKind.Done),
    cancelled: Number(line.kind === LineKind.Cancelled),
    estimated: line.kind === LineKind.Pending ? estimate : 0,
    estimatedTotal: estimate,
    lasted: getElapsed(line, TagName.Lasted),
    wasted: getElapsed(line, TagName.Wasted),
  };
};

const addTotals = (target: TotalsType, added: TotalsType): void => {
  target.comments += added.comments;
  target.projects += added.projects;
  target.tags += added.tags;
  target.pending += added.pending;
  target.done += added.done;
  target.cancelled += added.cancelled;
  target.estimated += added.estimated;
  target.estimatedTotal += added.estimatedTotal;
  target.lasted += added.lasted;
  target.wasted += added.wasted;
};

export const countFinished = ({
  done,
  cancelled,
}: TotalsType): number => done + cancelled;

export const countTodos = (totals: TotalsType): number => totals.pending + countFinished(totals);

export const computeStatistics = (lines: readonly LineType[], settings: SettingsType): StatisticsType => {
  const file = createTotals();
  const projects = new Map<number, TotalsType>();
  const open: {
    indent: number;
    totals: TotalsType;
  }[] = [];

  let isArchived = false;

  for (const [
    index,
    line,
  ] of lines.entries()) {
    if (line.kind === LineKind.Blank) {
      continue;
    }

    isArchived ||= settings.fileStatistics.ignoreArchive && isArchive(line, settings);

    const counts = countLine(line);

    if (!isArchived) {
      addTotals(file, counts);
    }

    // ! A note never closes a project: only a project or a todo at the same level does.
    while (line.kind !== LineKind.Note && open.length > 0 && line.indent <= (open.at(-1)?.indent ?? 0)) {
      open.pop();
    }

    for (const {
      indent,
      totals,
    } of open) {
      if (line.indent > indent) {
        addTotals(totals, counts);
      }
    }

    if (line.kind === LineKind.Project) {
      const totals = createTotals();

      projects.set(index, totals);
      open.push({
        indent: line.indent,
        totals,
      });
    }
  }

  return {
    file,
    projects,
  };
};

const percentage = (part: number, total: number): number => (total ? Math.round((part / total) * 100) : 100);

export const renderStatistics = (template: string, totals: TotalsType, settings: SettingsType): string => {
  const {
    comments,
    projects,
    tags,
    pending,
    done,
    cancelled,
    estimated,
    estimatedTotal,
    lasted,
    wasted,
  } = totals;
  const all = countTodos(totals);
  const finished = countFinished(totals);
  const time = (seconds: number, format: DurationFormat) => (seconds ? formatDuration(seconds, format) : '');

  const values: Record<string, string | number> = {
    comments,
    projects,
    tags,
    pending,
    done,
    cancelled,
    all,
    finished,
    'percentage': percentage(finished, all),
    'est': time(estimated, settings.estimateFormat),
    'est-total': time(estimatedTotal, settings.estimateFormat),
    'est-finished': time(estimatedTotal - estimated, settings.estimateFormat),
    'est-finished-percentage': percentage(estimatedTotal - estimated, estimatedTotal),
    'lasted': time(lasted, settings.elapsed.format),
    'wasted': time(wasted, settings.elapsed.format),
    'elapsed': time(lasted + wasted, settings.elapsed.format),
  };

  return template.replace(TOKEN_PATTERN, (token, name: string) => String(values[name] ?? token)).trim();
};
