import { execFile } from 'node:child_process';
import { access, constants } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { env } from './env.ts';
import { isMissingFile } from './fs.utils.ts';

const run = promisify(execFile);

const CLI_NAMES = [
  'orca-ide',
  'orca',
];
const CLI_TIMEOUT_MS = 15_000;

// ! Never look "orca" up in PATH: on Linux it is often the GNOME screen reader.
const findCli = async (): Promise<string | null> => {
  // ! On Windows the command is a .cmd file, which needs a shell, and a file name must never reach one.
  if (!env.orcaResourcesPath || process.platform === 'win32') {
    return null;
  }

  for (const name of CLI_NAMES) {
    const path = join(env.orcaResourcesPath, 'bin', name);

    try {
      await access(path, constants.X_OK);

      return path;
    } catch (e: unknown) {
      if (!isMissingFile(e)) {
        throw e;
      }
    }
  }

  return null;
};

export const openAtLine = async (root: string, path: string, line: number): Promise<boolean> => {
  const cli = await findCli();

  if (!cli) {
    return false;
  }

  await run(cli, [
    'file',
    'open',
    '--path',
    path,
    '--line',
    String(line),
    '--focus',
  ], {
    cwd: root,
    timeout: CLI_TIMEOUT_MS,
  });

  return true;
};
