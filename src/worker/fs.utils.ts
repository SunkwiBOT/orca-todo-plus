const MISSING_FILE_CODES = new Set([
  'ENOENT',
  'ENOTDIR',
  'EACCES',
  'EPERM',
  'ELOOP',
]);

export const isMissingFile = (e: unknown): boolean =>
  e instanceof Error && 'code' in e && MISSING_FILE_CODES.has(String(e.code));
