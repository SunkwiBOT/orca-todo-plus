import {
  codeFolding,
  foldGutter,
  foldService,
  type EditorState,
} from '../../vendor/libraries.js';
import { LineKind } from '../core/line.ts';
import { analysis } from './analysis.ts';

const findFold = (state: EditorState, lineStart: number): {
  from: number;
  to: number;
} | null => {
  const {
    lines,
  } = state.field(analysis);
  const {
    number,
    to,
  } = state.doc.lineAt(lineStart);
  const line = lines[number - 1];

  if (!line || line.kind === LineKind.Blank) {
    return null;
  }

  let last = number;

  for (let next = number + 1; next <= lines.length; next++) {
    const child = lines[next - 1];

    if (!child || child.kind === LineKind.Blank) {
      continue;
    }
    if (child.indent <= line.indent) {
      break;
    }

    last = next;
  }

  return last > number
    ? {
        from: to,
        to: state.doc.line(last).to,
      }
    : null;
};

export const folding = [
  codeFolding(),
  foldService.of(findFold),
  foldGutter({
    openText: '⌄',
    closedText: '›',
  }),
];
