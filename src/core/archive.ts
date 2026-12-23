import { parseDate } from './date.utils.ts';
import {
  LineKind,
  TagName,
  findArchiveIndex,
  isFinished,
  isTodo,
  type LineType,
} from './line.ts';
import type { TodoContextType } from './todo.ts';

type ArchivedType = {
  texts: string[];
  finishedAt: number;
};

const FIRST_INDENTATION = /^(?:\t| {1,8})(?=\S)/;

const detectIndentation = (texts: readonly string[], fallback: string): string => {
  for (const text of texts) {
    const match = FIRST_INDENTATION.exec(text);

    if (match) {
      return match[0];
    }
  }

  return fallback;
};

const getParentProjects = (lines: readonly LineType[], start: number): string[] => {
  const names: string[] = [];

  let {
    indent,
  } = lines[start] ?? {
    indent: 0,
  };

  for (let index = start - 1; index >= 0 && indent > 0; index--) {
    const line = lines[index];

    if (!line || line.kind === LineKind.Blank || line.indent >= indent) {
      continue;
    }

    indent = line.indent;

    if (line.projectName !== null) {
      names.unshift(line.projectName);
    }
  }

  return names;
};

// ! A line that ends with ":" under a todo is a title in its notes, unless todos follow it.
const getNoteIndexes = (lines: readonly LineType[], start: number, end: number): number[] => {
  const {
    indent,
  } = lines[start] ?? {
    indent: 0,
  };
  const indexes: number[] = [];

  for (let index = start + 1; index < end; index++) {
    const line = lines[index];

    if (!line || line.kind === LineKind.Blank) {
      continue;
    }
    if (line.indent <= indent) {
      break;
    }

    indexes.push(index);
  }

  const hasTodo = indexes.some((index) => {
    const line = lines[index];

    return line && isTodo(line);
  });

  if (!hasTodo) {
    return indexes;
  }

  const firstOther = indexes.findIndex((index) => lines[index]?.kind !== LineKind.Note);

  return indexes.slice(0, firstOther);
};

export const archiveFinished = (texts: readonly string[], {
  settings,
  parse,
}: TodoContextType): string[] => {
  const {
    archive,
    finished,
  } = settings;
  const lines = texts.map(parse);
  const archiveIndex = findArchiveIndex(lines, settings);
  const end = archiveIndex === -1 ? lines.length : archiveIndex;
  const indentation = detectIndentation(texts, settings.indentation);
  const removed = new Set<number>();
  const archived: ArchivedType[] = [];

  for (let index = 0; index < end; index++) {
    const line = lines[index];

    if (!line || !isFinished(line)) {
      continue;
    }

    const projects = archive.projectTag ? getParentProjects(lines, index) : [];

    const projectTag = projects.length > 0
      ? ` @${TagName.Project}(${projects.join(archive.projectSeparator)})`
      : '';

    const finishedTag = line.tags.find(({
      name,
    }) => name === TagName.Done || name === TagName.Cancelled);
    const noteIndexes = getNoteIndexes(lines, index, end);
    const noteIndent = Math.min(...noteIndexes.map((noteIndex) => lines[noteIndex]?.indent ?? 0));

    const notes = noteIndexes.map((noteIndex) => {
      const extraIndent = ' '.repeat((lines[noteIndex]?.indent ?? 0) - noteIndent);

      return `${indentation}${indentation}${extraIndent}${(texts[noteIndex] ?? '').trim()}`;
    });

    removed.add(index);

    for (const noteIndex of noteIndexes) {
      removed.add(noteIndex);
    }

    archived.push({
      texts: [
        `${indentation}${(texts[index] ?? '').trim()}${projectTag}`,
        ...notes,
      ],
      finishedAt: (finishedTag?.value && parseDate(finishedTag.value, finished.format)?.getTime()) || 0,
    });
  }

  const isEmptyProject = (index: number): boolean => {
    const {
      indent,
    } = lines[index] ?? {
      indent: 0,
    };

    for (let next = index + 1; next < lines.length; next++) {
      const child = lines[next];

      if (!child || child.kind === LineKind.Blank || removed.has(next)) {
        continue;
      }
      if (child.indent < indent) {
        return true;
      }
      if (child.indent === indent) {
        return child.kind !== LineKind.Note;
      }
      if (child.kind !== LineKind.Project) {
        return false;
      }
    }

    return true;
  };

  if (archive.removeEmptyProjects) {
    for (let index = 0; index < end; index++) {
      if (lines[index]?.kind === LineKind.Project && isEmptyProject(index)) {
        removed.add(index);
      }
    }
  }

  if (archive.emptyLines >= 0) {
    let streak = 0;

    for (const [
      index,
      line,
    ] of lines.entries()) {
      if (removed.has(index)) {
        continue;
      }

      streak = line.kind === LineKind.Blank ? streak + 1 : 0;

      if (streak > archive.emptyLines) {
        removed.add(index);
      }
    }
  }

  if (archive.sortByDate) {
    archived.sort((a, b) => b.finishedAt - a.finishedAt);
  }

  const kept = (from: number, to?: number) => texts.slice(from, to).filter((_, index) => !removed.has(from + index));
  const entries = archived.flatMap((entry) => entry.texts);

  if (archiveIndex !== -1) {
    return [
      ...kept(0, archiveIndex),
      texts[archiveIndex] ?? '',
      ...entries,
      ...kept(archiveIndex + 1),
    ];
  }

  const result = kept(0);

  if (entries.length === 0) {
    return result;
  }

  while (result.at(-1)?.trim() === '') {
    result.pop();
  }

  return [
    ...result,
    ...(result.length > 0
      ? [
          '',
        ]
      : []),
    `${archive.name}:`,
    ...entries,
    '',
  ];
};
