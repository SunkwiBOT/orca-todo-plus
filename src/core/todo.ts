import { formatDate, parseDate } from './date.utils.ts';
import { formatDuration } from './duration.utils.ts';
import {
  LineKind,
  TagName,
  isTodo,
  type LineParserType,
} from './line.ts';
import type { SettingsType, StampType } from './settings.ts';
import { SYMBOL_PATTERN } from './symbols.ts';

export type TodoContextType = {
  settings: SettingsType;
  parse: LineParserType;
  now: Date;
};

export type TodoCommandType = (text: string, context: TodoContextType) => string;

type TargetKindType = LineKind.Pending | LineKind.Done | LineKind.Cancelled | LineKind.Note;

export const removeTags = (text: string, names: Iterable<string>, parse: LineParserType): string => {
  const removed = new Set(names);
  const tags = parse(text).tags.filter(({
    name,
  }) => removed.has(name));

  if (tags.length === 0) {
    return text;
  }

  return tags
    .reduceRight((result, {
      from,
      to,
    }) => result.slice(0, from).trimEnd() + result.slice(to), text)
    .trimEnd();
};

const addTag = (text: string, tag: string): string => `${text.trimEnd()} @${tag}`;

const stamp = (name: TagName, {
  time,
  format,
}: StampType, now: Date): string =>
  time ? `${name}(${formatDate(now, format)})` : name;

const setSymbol = (text: string, symbol: string): string => {
  const match = SYMBOL_PATTERN.exec(text);
  const start = match?.[1]?.length ?? text.length - text.trimStart().length;
  const end = match ? match[0].length : start;

  return `${text.slice(0, start)}${symbol && `${symbol} `}${text.slice(end)}`;
};

const unfinish = (text: string, parse: LineParserType): string =>
  removeTags(text, [
    TagName.Done,
    TagName.Cancelled,
    TagName.Lasted,
    TagName.Wasted,
  ], parse);

const finish = (text: string, isDone: boolean, {
  settings,
  parse,
  now,
}: TodoContextType): string => {
  const started = parse(text).tags.find(({
    name,
  }) => name === TagName.Started);
  const {
    symbols,
    finished,
    elapsed,
  } = settings;
  const isSymbolShared = symbols.box === (isDone ? symbols.done : symbols.cancelled);

  let result = unfinish(text, parse);

  if (!started && !finished.isEnabled && !isSymbolShared) {
    return result;
  }

  result = addTag(result, stamp(isDone ? TagName.Done : TagName.Cancelled, finished, now));

  const startedAt = started?.value ? parseDate(started.value, settings.started.format) : null;

  if (!elapsed.isEnabled || !startedAt) {
    return result;
  }

  const duration = formatDuration((now.getTime() - startedAt.getTime()) / 1000, elapsed.format);

  return addTag(result, `${isDone ? TagName.Lasted : TagName.Wasted}(${duration})`);
};

const setKind = (text: string, kind: TargetKindType, context: TodoContextType): string => {
  const {
    settings,
    parse,
    now,
  } = context;
  const {
    symbols,
    created,
  } = settings;

  const nextSymbol = {
    [LineKind.Pending]: symbols.box,
    [LineKind.Done]: symbols.done,
    [LineKind.Cancelled]: symbols.cancelled,
    [LineKind.Note]: '',
  }[kind];

  const wasTodo = isTodo(parse(text));

  let result = setSymbol(text, nextSymbol);

  if (!wasTodo && created.isEnabled) {
    result = addTag(result, stamp(TagName.Created, created, now));
  }

  if (kind === LineKind.Pending) {
    return wasTodo ? unfinish(result, parse) : result;
  }

  if (kind === LineKind.Note) {
    return removeTags(unfinish(result, parse), [
      TagName.Started,
      TagName.Created,
    ], parse);
  }

  return finish(result, kind === LineKind.Done, context);
};

const toggle = (kind: LineKind.Done | LineKind.Cancelled): TodoCommandType => (text, context) =>
  setKind(text, context.parse(text).kind === kind ? LineKind.Pending : kind, context);

export const toggleBox: TodoCommandType = (text, context) =>
  setKind(text, context.parse(text).kind === LineKind.Pending ? LineKind.Note : LineKind.Pending, context);

export const toggleDone = toggle(LineKind.Done);

export const toggleCancelled = toggle(LineKind.Cancelled);

export const toggleStart: TodoCommandType = (text, {
  settings,
  parse,
  now,
}) => {
  const line = parse(text);

  if (line.kind !== LineKind.Pending) {
    return text;
  }

  if (line.tags.some(({
    name,
  }) => name === TagName.Started)) {
    return removeTags(text, [
      TagName.Started,
    ], parse);
  }

  return addTag(text, stamp(TagName.Started, settings.started, now));
};
