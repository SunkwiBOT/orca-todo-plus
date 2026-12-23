import { diff3Merge } from '../../vendor/libraries.js';
import { splitLines } from '../core/text.utils.ts';

export const getLineBreak = (text: string): string => {
  const windowsCount = text.split('\r\n').length - 1;
  const totalCount = text.split('\n').length - 1;

  return windowsCount > totalCount / 2 ? '\r\n' : '\n';
};

export const mergeTexts = (base: string, outside: string, mine: string): string =>
  diff3Merge(splitLines(mine), splitLines(base), splitLines(outside), {
    excludeFalseConflicts: true,
  })
    .flatMap(({
      ok,
      conflict,
    }) => ok ?? [
      ...conflict.b,
      ...conflict.a,
    ])
    .join(getLineBreak(outside));

export const getDocument = () => {
  if (!orca.document) {
    throw new Error('This file only runs as an Orca editor');
  }

  return orca.document;
};
