import type { CommentType } from '../core/embedded.ts';
import {
  LineKind,
  TIMEKEEPING_TAGS,
  findArchiveIndex,
  type LineParserType,
  type LineType,
} from '../core/line.ts';
import type { SettingsType } from '../core/settings.ts';
import {
  computeStatistics,
  countFinished,
  countTodos,
} from '../core/statistics.ts';
import { SYMBOL_PATTERN } from '../core/symbols.ts';
import { removeTags } from '../core/todo.ts';
import type { TreeAnswerType, TreeNodeType } from '../protocol.ts';
import type { ScannedFileType } from './scan.ts';

export type TodoFileType = {
  texts: string[];
  lines: LineType[];
};

type TreeType = Omit<TreeAnswerType, 'status'>;

type BudgetType = {
  take: (node: TreeNodeType) => boolean;
  isExceeded: () => boolean;
};

type OutlineEntryType = {
  indent: number;
  node: TreeNodeType;
  isMatch: boolean;
  isAttached: boolean;
  parent: OutlineEntryType | undefined;
};

// ! Orca refuses to draw a panel over 2000 tree items or about 512 KiB of data. Both limits leave
// ! room for the rest of the panel.
const MAX_NODES = 1900;
const MAX_TREE_BYTES = 409_600;
const MAX_LABEL_LENGTH = 200;

const DEFAULT_COMMENT_ICON = 'flag';

const COMMENT_ICONS = new Map<string, TreeNodeType['icon']>([
  [
    'FIXME',
    'bug',
  ],
  [
    'FIX',
    'bug',
  ],
  [
    'BUG',
    'bug',
  ],
  [
    'DEBUG',
    'bug',
  ],
  [
    'UGLY',
    'warning',
  ],
  [
    'HACK',
    'warning',
  ],
  [
    'REVIEW',
    'search',
  ],
  [
    'OPTIMIZE',
    'zap',
  ],
  [
    'NOTE',
    'info',
  ],
  [
    'IDEA',
    'lightbulb',
  ],
]);

const TODO_ICONS = new Map<LineKind, TreeNodeType['icon']>([
  [
    LineKind.Project,
    'folder',
  ],
  [
    LineKind.Done,
    'check',
  ],
  [
    LineKind.Cancelled,
    'close',
  ],
]);

const createBudget = (): BudgetType => {
  let nodes = 0;
  let bytes = 0;
  let isExceeded = false;

  return {
    take: (node) => {
      const nodeBytes = Buffer.byteLength(JSON.stringify(node)) + 1;

      if (isExceeded || nodes + 1 > MAX_NODES || bytes + nodeBytes > MAX_TREE_BYTES) {
        isExceeded = true;

        return false;
      }

      nodes += 1;
      bytes += nodeBytes;

      return true;
    },
    isExceeded: () => isExceeded,
  };
};

const clip = (text: string): string =>
  text.length > MAX_LABEL_LENGTH ? `${text.slice(0, MAX_LABEL_LENGTH - 1)}…` : text;

const createMatcher = (filter: string): ((text: string) => boolean) => {
  const query = filter.trim().toLowerCase();

  return (text) => !query || text.toLowerCase().includes(query);
};

const createNodeKey = (path: string, line: number, column = 1): string => `${line}:${column}:${path}`;

export const parseNodeKey = (key: string): {
  path: string;
  line: number;
} | null => {
  const [
    ,
    line,
    path,
  ] = /^(\d+):\d+:(.+)$/s.exec(key) ?? [];

  return line && path
    ? {
        path,
        line: Number(line),
      }
    : null;
};

const addChild = (parent: TreeNodeType, node: TreeNodeType): void => {
  parent.children ??= [];
  parent.children.push(node);
};

const addOutline = (
  fileNode: TreeNodeType,
  path: string,
  {
    texts,
    lines,
  }: TodoFileType,
  matches: (text: string) => boolean,
  parse: LineParserType,
  budget: BudgetType,
): void => {
  const open: OutlineEntryType[] = [];

  const attach = (entry: OutlineEntryType): boolean => {
    if (entry.isAttached) {
      return true;
    }
    if (entry.parent && !attach(entry.parent)) {
      return false;
    }
    if (!budget.take(entry.node)) {
      return false;
    }

    addChild(entry.parent?.node ?? fileNode, entry.node);
    entry.isAttached = true;

    return true;
  };

  for (const [
    index,
    line,
  ] of lines.entries()) {
    if (line.kind === LineKind.Blank || line.kind === LineKind.Note) {
      continue;
    }

    while (open.length > 0 && line.indent <= (open.at(-1)?.indent ?? 0)) {
      open.pop();
    }

    const parent = open.at(-1);
    const text = removeTags(texts[index] ?? '', TIMEKEEPING_TAGS, parse).replace(SYMBOL_PATTERN, '').trim();
    const icon = TODO_ICONS.get(line.kind);

    const entry: OutlineEntryType = {
      indent: line.indent,
      node: {
        key: createNodeKey(path, index + 1),
        label: clip(text) || '…',
        ...(icon && {
          icon,
        }),
      },
      isMatch: Boolean(parent?.isMatch) || matches(text),
      isAttached: false,
      parent,
    };

    if (entry.isMatch && !attach(entry)) {
      return;
    }

    open.push(entry);
  }
};

export const buildFilesTree = (
  files: readonly ScannedFileType<TodoFileType>[],
  filter: string,
  settings: SettingsType,
  parse: LineParserType,
): TreeType => {
  const matches = createMatcher(filter);
  const budget = createBudget();
  const nodes: TreeNodeType[] = [];

  let total = 0;

  for (const {
    path,
    value,
  } of files) {
    const archiveIndex = findArchiveIndex(value.lines, settings);
    const end = archiveIndex === -1 ? value.lines.length : archiveIndex;
    const active = {
      texts: value.texts.slice(0, end),
      lines: value.lines.slice(0, end),
    };
    const isPathMatch = matches(path);

    if (!isPathMatch && !active.texts.some(matches)) {
      continue;
    }

    const {
      file,
    } = computeStatistics(active.lines, settings);
    const todoCount = countTodos(file);

    const node: TreeNodeType = {
      key: createNodeKey(path, 1, 0),
      label: path,
      icon: 'file',
      ...(todoCount > 0 && {
        description: `${countFinished(file)}/${todoCount}`,
      }),
    };

    total += file.pending;

    if (!budget.take(node)) {
      continue;
    }

    nodes.push(node);
    addOutline(node, path, active, isPathMatch ? () => true : matches, parse, budget);
  }

  return {
    nodes,
    total,
    isTruncated: budget.isExceeded(),
  };
};

export const buildCommentsTree = (
  files: readonly ScannedFileType<CommentType[]>[],
  filter: string,
  {
    embedded,
  }: SettingsType,
): TreeType => {
  const matches = createMatcher(filter);
  const budget = createBudget();
  const root: TreeNodeType = {
    key: '',
    label: '',
    children: [],
  };
  const groups = new Map<string, TreeNodeType>();

  let total = 0;

  const getGroup = (parent: TreeNodeType, node: TreeNodeType): TreeNodeType | null => {
    const known = groups.get(node.key);

    if (known) {
      return known;
    }
    if (!budget.take(node)) {
      return null;
    }

    groups.set(node.key, node);
    addChild(parent, node);

    return node;
  };

  const addComment = (path: string, {
    type,
    message,
    text,
    line,
    column,
  }: CommentType): void => {
    const icon = COMMENT_ICONS.get(type) ?? DEFAULT_COMMENT_ICON;
    const typeGroup = embedded.groupByType
      ? getGroup(root, {
          key: `type:${type}`,
          label: type,
          icon,
        })
      : root;

    const fileGroup = typeGroup && embedded.groupByFile
      ? getGroup(typeGroup, {
          key: `file:${embedded.groupByType ? type : ''}:${path}`,
          label: path,
          icon: 'file',
        })
      : typeGroup;

    const node: TreeNodeType = {
      key: createNodeKey(path, line, column),
      label: clip(embedded.wholeLine ? text : message || type),
      description: embedded.groupByFile ? String(line) : `${path}:${line}`,
      ...(!embedded.groupByType && {
        icon,
      }),
    };

    if (fileGroup && budget.take(node)) {
      addChild(fileGroup, node);
    }
  };

  for (const {
    path,
    value,
  } of files) {
    const isPathMatch = matches(path);

    for (const comment of value) {
      if (!isPathMatch && !matches(comment.text)) {
        continue;
      }

      total += 1;
      addComment(path, comment);
    }
  }

  const nodes = root.children ?? [];

  if (embedded.groupByType) {
    nodes.sort((a, b) => a.label.localeCompare(b.label));
  }

  return {
    nodes,
    total,
    isTruncated: budget.isExceeded(),
  };
};
