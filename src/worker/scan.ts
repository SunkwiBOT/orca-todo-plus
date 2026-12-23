import {
  lstat,
  readFile,
  readdir,
} from 'node:fs/promises';
import { join } from 'node:path';
import { isTodoFile } from '../core/todo-files.ts';
import { isMissingFile } from './fs.utils.ts';
import { listGitFiles } from './git.ts';

export type ScannedFileType<T> = {
  path: string;
  value: T;
};

type FileListType = {
  paths: string[];
  isTruncated: boolean;
};

type WalkType = {
  todoFiles: string[];
  otherFiles: string[];
  repositories: string[];
  isTruncated: boolean;
};

type CacheEntryType<T> = {
  modifiedAt: number;
  size: number;
  value: T;
};

const MAX_FILES = 100_000;
const MAX_FILE_BYTES = 1_048_576;
const READ_BATCH = 64;
const SKIPPED_FILES = /^changelog(?:\.|$)|\.min\.|\.(?:map|lock|svg)$|^(?:package-lock\.json|pnpm-lock\.yaml)$/i;

const getName = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

const isSourceFile = (path: string): boolean => {
  const name = getName(path);

  return !name.startsWith('.') && !SKIPPED_FILES.test(name) && !isTodoFile(name);
};

const createFolderFilter = (excludedFolders: readonly string[]): ((name: string) => boolean) => {
  const excluded = new Set(excludedFolders);

  return (name) => !name.startsWith('.') && !excluded.has(name);
};

const walk = async (root: string, isListed: (folderName: string) => boolean): Promise<WalkType> => {
  const result: WalkType = {
    todoFiles: [],
    otherFiles: [],
    repositories: [],
    isTruncated: false,
  };
  const folders = [
    {
      path: '',
      isInRepository: false,
    },
  ];

  for (let folder = folders.pop(); folder; folder = folders.pop()) {
    try {
      const entries = await readdir(join(root, folder.path), {
        withFileTypes: true,
      });
      const isRepository = entries.some(({
        name,
      }) => name === '.git');
      const isInRepository = folder.isInRepository || isRepository;

      if (isRepository) {
        result.repositories.push(folder.path);
      }

      for (const entry of entries) {
        const path = folder.path ? `${folder.path}/${entry.name}` : entry.name;

        if (entry.isDirectory()) {
          if (isListed(entry.name)) {
            folders.push({
              path,
              isInRepository,
            });
          }
        } else if (entry.isFile() && isTodoFile(entry.name)) {
          result.todoFiles.push(path);
        } else if (entry.isFile() && !isInRepository && isSourceFile(path)) {
          if (result.otherFiles.length < MAX_FILES) {
            result.otherFiles.push(path);
          } else {
            result.isTruncated = true;
          }
        }
      }
    } catch (e: unknown) {
      if (!isMissingFile(e)) {
        throw e;
      }
    }
  }

  return result;
};

export const listTodoFiles = async (root: string, excludedFolders: readonly string[]): Promise<FileListType> => {
  const {
    todoFiles,
  } = await walk(root, createFolderFilter(excludedFolders));

  return {
    paths: todoFiles.sort().slice(0, MAX_FILES),
    isTruncated: todoFiles.length > MAX_FILES,
  };
};

export const listSourceFiles = async (root: string, excludedFolders: readonly string[]): Promise<FileListType> => {
  const isListed = createFolderFilter(excludedFolders);
  const {
    otherFiles,
    repositories,
    isTruncated,
  } = await walk(root, isListed);
  const isRootRepository = repositories.includes('');

  // ! The workspace can be a folder inside a larger repository, so Git is asked about it too.
  const rootFiles = await listGitFiles(root);
  const paths = new Set(rootFiles ?? (isRootRepository ? [] : otherFiles));

  for (const repository of repositories.filter(Boolean)) {
    for (const path of (await listGitFiles(join(root, repository))) ?? []) {
      paths.add(`${repository}/${path}`);
    }
  }

  const sourceFiles = [
    ...paths,
  ]
    .filter((path) => isSourceFile(path) && path.split('/').slice(0, -1).every(isListed))
    .sort();

  return {
    paths: sourceFiles.slice(0, MAX_FILES),
    isTruncated: isTruncated || sourceFiles.length > MAX_FILES,
  };
};

export const createFileReader = <T>(parse: (content: string) => T) => {
  let cache = new Map<string, CacheEntryType<T>>();

  const read = async (path: string): Promise<CacheEntryType<T> | null> => {
    try {
      // ! Never follow links: they can lead out of the workspace.
      const file = await lstat(path);

      if (!file.isFile() || file.size > MAX_FILE_BYTES) {
        return null;
      }

      const cached = cache.get(path);

      if (cached && cached.modifiedAt === file.mtimeMs && cached.size === file.size) {
        return cached;
      }

      const content = await readFile(path, 'utf8');
      const isBinary = content.includes('\0');

      return {
        modifiedAt: file.mtimeMs,
        size: file.size,
        value: parse(isBinary ? '' : content),
      };
    } catch (e: unknown) {
      if (isMissingFile(e)) {
        return null;
      }

      throw e;
    }
  };

  return async (root: string, paths: readonly string[]): Promise<ScannedFileType<T>[]> => {
    const nextCache = new Map<string, CacheEntryType<T>>();
    const files: ScannedFileType<T>[] = [];

    for (let start = 0; start < paths.length; start += READ_BATCH) {
      const batch = paths.slice(start, start + READ_BATCH);
      const entries = await Promise.all(batch.map(async (path) => ({
        path,
        entry: await read(join(root, path)),
      })));

      for (const {
        path,
        entry,
      } of entries) {
        if (!entry) {
          continue;
        }

        nextCache.set(join(root, path), entry);
        files.push({
          path,
          value: entry.value,
        });
      }
    }

    cache = nextCache;

    return files;
  };
};
