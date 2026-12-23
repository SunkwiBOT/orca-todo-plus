import {
  readFile,
  readdir,
  realpath,
  stat,
  writeFile,
} from 'node:fs/promises';
import {
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from 'node:path';
import type { OrcaWorkerApi } from 'orca/worker';
import { createCommentFinder, type CommentType } from '../core/embedded.ts';
import { createLineParser, type LineParserType } from '../core/line.ts';
import {
  readDefaults,
  readSettings,
  type SettingsType,
} from '../core/settings.ts';
import { describeError, splitLines } from '../core/text.utils.ts';
import { isTodoFile } from '../core/todo-files.ts';
import {
  WorkspaceStatus,
  type RevealType,
  type TreeAnswerType,
} from '../protocol.ts';
import { isMissingFile } from './fs.utils.ts';
import { openAtLine } from './orca-cli.ts';
import {
  createFileReader,
  listSourceFiles,
  listTodoFiles,
} from './scan.ts';
import {
  buildCommentsTree,
  buildFilesTree,
  parseNodeKey,
  type TodoFileType,
} from './trees.ts';

type WorkspaceType = {
  id: string;
  path: string;
};

type ReadersType = {
  settings: SettingsType;
  parse: LineParserType;
  readTodos: ReturnType<typeof createFileReader<TodoFileType>>;
  readComments: ReturnType<typeof createFileReader<CommentType[]>>;
};

const MANIFEST_URL = new URL('../../orca-plugin.json', import.meta.url);
const WSL_PATH = /^(?:\\\\|\/\/)wsl(?:\.localhost|\$)[\\/]/i;
const REVEAL_LIFETIME_MS = 10_000;

const createEmptyAnswer = (status: WorkspaceStatus): TreeAnswerType => ({
  status,
  nodes: [],
  total: 0,
  isTruncated: false,
});

const isInsideFolder = (folder: string, path: string): boolean => {
  const relativePath = relative(folder, path);

  return relativePath !== '..' && !relativePath.startsWith(`..${sep}`) && !isAbsolute(relativePath);
};

const isRegularFile = async (root: string, name: string): Promise<boolean> => {
  try {
    const path = await realpath(join(root, name));

    return isInsideFolder(await realpath(root), path) && (await stat(path)).isFile();
  } catch (e: unknown) {
    if (isMissingFile(e)) {
      return false;
    }

    throw e;
  }
};

const findTodoFile = async (root: string, preferredName: string): Promise<string | null> => {
  const names = (await readdir(root)).filter(isTodoFile);

  if (names.includes(preferredName)) {
    if (await isRegularFile(root, preferredName)) {
      return preferredName;
    }

    throw new Error(`"${preferredName}" is a folder, or a link that leads out of the workspace`);
  }

  for (const name of names) {
    if (await isRegularFile(root, name)) {
      return name;
    }
  }

  return null;
};

export default function activate(orca: OrcaWorkerApi): void {
  let readers: Promise<ReadersType> | null = null;
  let reveal: (RevealType & {
    expiresAt: number;
  }) | null = null;

  const createReaders = async (): Promise<ReadersType> => {
    const defaults = readDefaults(JSON.parse(await readFile(MANIFEST_URL, 'utf8')));
    const settings = readSettings(await orca.settings.get(), defaults);
    const parse = createLineParser(settings);

    return {
      settings,
      parse,
      readTodos: createFileReader((content) => {
        const texts = splitLines(content);

        return {
          texts,
          lines: texts.map(parse),
        };
      }),
      readComments: createFileReader(createCommentFinder(settings)),
    };
  };

  const getReaders = (): Promise<ReadersType> => {
    readers ??= createReaders().catch((e: unknown) => {
      readers = null;

      throw e;
    });

    return readers;
  };

  const getWorkspace = async (): Promise<WorkspaceType | WorkspaceStatus.None | WorkspaceStatus.Remote> => {
    const context = await orca.host.call('workspace.readContext');

    if (!context?.workspaceId) {
      return WorkspaceStatus.None;
    }

    const {
      workspaces,
    } = await orca.host.call('workspace.list');
    const workspace = workspaces.find(({
      id,
    }) => id === context.workspaceId);

    if (!workspace) {
      return WorkspaceStatus.Remote;
    }

    const {
      id,
      path,
      hostId,
    } = workspace;
    const isLocal = (hostId === null || hostId === 'local') && !WSL_PATH.test(path);

    return isLocal
      ? {
          id,
          path,
        }
      : WorkspaceStatus.Remote;
  };

  const requireWorkspace = async (): Promise<WorkspaceType> => {
    const workspace = await getWorkspace();

    if (typeof workspace === 'string') {
      throw new Error('Open a workspace on this computer first');
    }

    return workspace;
  };

  // ! Orca gives the line to its own editor only, so a todo editor asks the worker for it.
  const requestReveal = async (path: string, line: number): Promise<void> => {
    const text = splitLines(await readFile(path, 'utf8'))[line - 1];

    if (text === undefined) {
      return;
    }

    reveal = {
      line,
      text,
      expiresAt: Date.now() + REVEAL_LIFETIME_MS,
    };
  };

  const openFile = async (path: string, line: number): Promise<void> => {
    const workspace = await requireWorkspace();
    const absolutePath = resolve(workspace.path, path);

    if (!isInsideFolder(workspace.path, absolutePath)) {
      throw new Error('This file is outside the current workspace');
    }

    if (isTodoFile(path.slice(path.lastIndexOf('/') + 1))) {
      await requestReveal(absolutePath, line);
    }

    const isOpen = await openAtLine(workspace.path, absolutePath, line).catch((e: unknown) => {
      orca.log(`Could not open at line ${line}: ${describeError(e)}`);

      return false;
    });

    if (!isOpen) {
      await orca.host.call('editor.open', {
        workspaceId: workspace.id,
        path: relative(workspace.path, absolutePath),
      });
    }

    if (reveal) {
      orca.panels.post('reveal.requested', {
        line: reveal.line,
        text: reveal.text,
      });
    }
  };

  orca.settings.onDidChange(() => {
    readers = null;
  });

  orca.panels.handle('files.list', async ({
    filter,
  }) => {
    const workspace = await getWorkspace();

    if (typeof workspace === 'string') {
      return createEmptyAnswer(workspace);
    }

    const {
      settings,
      parse,
      readTodos,
    } = await getReaders();
    const {
      paths,
      isTruncated,
    } = await listTodoFiles(workspace.path, settings.file.excludedFolders);
    const tree = buildFilesTree(await readTodos(workspace.path, paths), filter, settings, parse);

    return {
      ...tree,
      status: WorkspaceStatus.Ready,
      isTruncated: isTruncated || tree.isTruncated,
    };
  });

  orca.panels.handle('comments.list', async ({
    filter,
  }) => {
    const workspace = await getWorkspace();

    if (typeof workspace === 'string') {
      return createEmptyAnswer(workspace);
    }

    const {
      settings,
      readComments,
    } = await getReaders();
    const {
      paths,
      isTruncated,
    } = await listSourceFiles(workspace.path, settings.file.excludedFolders);
    const tree = buildCommentsTree(await readComments(workspace.path, paths), filter, settings);

    return {
      ...tree,
      status: WorkspaceStatus.Ready,
      isTruncated: isTruncated || tree.isTruncated,
    };
  });

  orca.panels.handle('node.open', async ({
    key,
  }) => {
    const node = parseNodeKey(key);

    if (node) {
      await openFile(node.path, node.line);
    }

    return null;
  });

  orca.panels.handle('file.open', async ({
    path,
    line,
  }) => {
    await openFile(path, line);

    return null;
  });

  orca.panels.handle('reveal.take', () => {
    const taken = reveal;

    reveal = null;

    return taken && taken.expiresAt > Date.now()
      ? {
          line: taken.line,
          text: taken.text,
        }
      : null;
  });

  orca.commands.register('todo.open', async () => {
    const {
      path,
    } = await requireWorkspace();
    const {
      settings,
    } = await getReaders();
    const {
      name,
      defaultContent,
    } = settings.file;

    if (!isTodoFile(name) || /[\\/]/.test(name)) {
      throw new Error(`"${name}" is not a todo file name`);
    }

    const existingName = await findTodoFile(path, name);

    if (existingName === null) {
      await writeFile(join(path, name), defaultContent, {
        flag: 'wx',
      });
    }

    await openFile(existingName ?? name, 1);
  });
}
