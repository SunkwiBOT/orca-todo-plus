import { SYMBOL_PATTERN } from './symbols.ts';
import {
  escapeRegExp,
  isInside,
  matchSpans,
  type SpanType,
} from './text.utils.ts';
import type { SettingsType } from './settings.ts';

export enum LineKind {
  Blank = 'blank',
  Project = 'project',
  Pending = 'pending',
  Done = 'done',
  Cancelled = 'cancelled',
  Note = 'note',
}

export enum TagName {
  Created = 'created',
  Started = 'started',
  Done = 'done',
  Cancelled = 'cancelled',
  Lasted = 'lasted',
  Wasted = 'wasted',
  Estimate = 'est',
  Project = 'project',
}

enum MarkKind {
  Bold = 'bold',
  Italic = 'italic',
  Strikethrough = 'strikethrough',
}

type TagType = SpanType & {
  name: string;
  value: string | null;
  specialIndex: number;
};

export type LineType = {
  kind: LineKind;
  indent: number;
  tags: TagType[];
  codes: SpanType[];
  marks: (SpanType & {
    kind: MarkKind;
  })[];
  projectName: string | null;
};

export type LineParserType = (text: string) => LineType;

export const TIMEKEEPING_TAGS: ReadonlySet<string> = new Set([
  TagName.Created,
  TagName.Started,
  TagName.Done,
  TagName.Cancelled,
  TagName.Lasted,
  TagName.Wasted,
]);

export const TAB_WIDTH = 4;
const CACHE_LIMIT = 20_000;

const TAG_SOURCE = String.raw`@[^\s*~(]+(?:\([^)]*\))?`;
const TAG_PARTS = /^@([^(]+)(?:\(([^)]*)\))?$/;
const CODE_PATTERN = /(?<![a-z0-9])`[^`]*`(?![a-z])/gi;

const MARK_PATTERNS = [
  {
    kind: MarkKind.Bold,
    pattern: /(?<![a-z0-9])\*[^*]+\*(?![a-z])/gi,
  },
  {
    kind: MarkKind.Italic,
    pattern: /(?<![a-z0-9])_[^_]+_(?![a-z])/gi,
  },
  {
    kind: MarkKind.Strikethrough,
    pattern: /(?<![a-z0-9])~[^~]+~(?![a-z])/gi,
  },
];

const indentWidth = (text: string): number => {
  let width = 0;

  for (const character of text) {
    if (character === '\t') {
      width += TAB_WIDTH;
    } else if (character === ' ') {
      width += 1;
    } else {
      break;
    }
  }

  return width;
};

export const isFinished = ({
  kind,
}: LineType): boolean => kind === LineKind.Done || kind === LineKind.Cancelled;

export const isTodo = (line: LineType): boolean => line.kind === LineKind.Pending || isFinished(line);

export const isArchive = (line: LineType, {
  archive,
}: SettingsType): boolean =>
  line.kind === LineKind.Project && line.projectName === archive.name;

export const findArchiveIndex = (lines: readonly LineType[], settings: SettingsType): number =>
  lines.findIndex((line) => isArchive(line, settings));

const getTextEnd = (text: string, end: number): number => {
  let position = end;

  while (position > 0 && !text.charAt(position - 1).trim()) {
    position -= 1;
  }

  return position;
};

const getProjectName = (text: string, tags: readonly TagType[]): string | null => {
  let end = getTextEnd(text, text.length);

  for (let index = tags.length - 1; text.charAt(end - 1) !== ':'; index--) {
    const tag = tags[index];

    if (tag?.to !== end) {
      return null;
    }

    end = getTextEnd(text, tag.from);
  }

  return text.slice(0, end - 1).trim() || null;
};

export const createLineParser = ({
  tagNames,
  isFormatted,
}: SettingsType): LineParserType => {
  const names = tagNames.map(escapeRegExp).sort((a, b) => b.length - a.length);
  const special = names.length > 0 ? String.raw`@(?:${names.join('|')})(?:\([^)]*\)|(?![a-zA-Z]))|` : '';
  const tagPattern = new RegExp(`(?<![a-zA-Z0-9])(?:${special}${TAG_SOURCE})`, 'g');
  const cache = new Map<string, LineType>();

  const parseTags = (text: string, codes: SpanType[]): TagType[] => {
    if (!text.includes('@')) {
      return [];
    }

    return matchSpans(text, tagPattern)
      .filter(({
        from,
      }) => !isInside(from, codes))
      .map((span) => {
        const [
          ,
          name = '',
          value = null,
        ] = TAG_PARTS.exec(text.slice(span.from, span.to)) ?? [];

        return {
          ...span,
          name,
          value,
          specialIndex: tagNames.indexOf(name),
        };
      });
  };

  const getKind = (text: string, tags: TagType[], projectName: string | null): LineKind => {
    const [
      , ,
      box,
      done,
      cancelled,
    ] = SYMBOL_PATTERN.exec(text) ?? [];

    if (done) {
      return LineKind.Done;
    }
    if (cancelled) {
      return LineKind.Cancelled;
    }

    if (box) {
      if (tags.some(({
        name,
      }) => name === TagName.Done)) {
        return LineKind.Done;
      }
      if (tags.some(({
        name,
      }) => name === TagName.Cancelled)) {
        return LineKind.Cancelled;
      }

      return LineKind.Pending;
    }

    return projectName === null ? LineKind.Note : LineKind.Project;
  };

  const parse = (text: string): LineType => {
    const indent = indentWidth(text);

    if (!text.trim()) {
      return {
        kind: LineKind.Blank,
        indent,
        tags: [],
        codes: [],
        marks: [],
        projectName: null,
      };
    }

    const codes = isFormatted && text.includes('`') ? matchSpans(text, CODE_PATTERN) : [];
    const tags = parseTags(text, codes);

    const marks = isFormatted
      ? MARK_PATTERNS.flatMap(({
          kind,
          pattern,
        }) =>
          matchSpans(text, pattern)
            .filter(({
              from,
            }) => !isInside(from, codes))
            .map((span) => ({
              ...span,
              kind,
            })))
      : [];

    const projectName = SYMBOL_PATTERN.test(text) ? null : getProjectName(text, tags);

    return {
      kind: getKind(text, tags, projectName),
      indent,
      tags,
      codes,
      marks,
      projectName,
    };
  };

  return (text) => {
    const cached = cache.get(text);

    if (cached) {
      return cached;
    }

    if (cache.size >= CACHE_LIMIT) {
      cache.clear();
    }

    const line = parse(text);

    cache.set(text, line);

    return line;
  };
};
