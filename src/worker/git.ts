import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

const MAX_OUTPUT_BYTES = 268_435_456;
const NOT_A_REPOSITORY = 128;
const GIT_IS_MISSING = 'ENOENT';

// ! No "cwd": Windows would run a git.exe found in that folder. "core.fsmonitor" can name a program
// ! in the repository's own settings, and Git would start it.
export const listGitFiles = async (folder: string): Promise<string[] | null> => {
  try {
    const {
      stdout,
    } = await run(
      'git',
      [
        '-C',
        folder,
        '-c',
        'core.fsmonitor=false',
        'ls-files',
        '-z',
        '--cached',
        '--others',
        '--exclude-standard',
      ],
      {
        maxBuffer: MAX_OUTPUT_BYTES,
      },
    );

    return stdout.split('\0').filter(Boolean);
  } catch (e: unknown) {
    if (e instanceof Error && 'code' in e && (e.code === NOT_A_REPOSITORY || e.code === GIT_IS_MISSING)) {
      return null;
    }

    throw e;
  }
};
