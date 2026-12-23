import {
  EditorSelection,
  type ChangeSpec,
  type Command,
  type EditorState,
  type EditorView,
} from '../../vendor/libraries.js';
import { archiveFinished } from '../core/archive.ts';
import { SYMBOL_PATTERN } from '../core/symbols.ts';
import {
  toggleBox,
  toggleCancelled,
  toggleDone,
  toggleStart,
  type TodoCommandType,
  type TodoContextType,
} from '../core/todo.ts';
import { getConfiguration } from './analysis.ts';
import { getLineChanges, getTextChange } from './changes.ts';

const getContext = (view: EditorView): TodoContextType => ({
  ...getConfiguration(view.state),
  now: new Date(),
});

const splitSymbol = (text: string): [
  string,
  string,
] => {
  const length = SYMBOL_PATTERN.exec(text)?.[0].length ?? text.length - text.trimStart().length;

  return [
    text.slice(0, length),
    text.slice(length),
  ];
};

export const getSelectedLines = ({
  doc,
  selection,
}: EditorState): number[] => {
  const numbers = new Set<number>();

  for (const {
    from,
    to,
  } of selection.ranges) {
    const last = doc.lineAt(to).number;

    for (let number = doc.lineAt(from).number; number <= last; number++) {
      numbers.add(number);
    }
  }

  return [
    ...numbers,
  ];
};

const runOnLines = (command: TodoCommandType): Command => (view) => {
  const {
    state,
  } = view;

  if (state.readOnly) {
    return false;
  }

  const context = getContext(view);
  const numbers = getSelectedLines(state);
  const changes: ChangeSpec[] = [];

  for (const number of numbers) {
    const {
      text,
      from,
    } = state.doc.line(number);

    if (numbers.length > 1 && !text.trim()) {
      continue;
    }

    const [
      symbol,
      content,
    ] = splitSymbol(text);
    const [
      nextSymbol,
      nextContent,
    ] = splitSymbol(command(text, context));

    if (symbol !== nextSymbol) {
      changes.push(getTextChange(symbol, nextSymbol, from));
    }
    if (content !== nextContent) {
      changes.push(getTextChange(content, nextContent, from + symbol.length));
    }
  }

  const changeSet = state.changes(changes);

  if (changeSet.empty) {
    return true;
  }

  // ! At the end of a line, stay before the tag that was just added, but after a symbol that was just added.
  const move = (position: number): number => {
    const {
      text,
      from,
    } = state.doc.lineAt(position);
    const isBeforeContent = position - from <= splitSymbol(text)[0].length;

    return changeSet.mapPos(position, isBeforeContent ? 1 : -1);
  };

  view.dispatch({
    changes: changeSet,
    selection: EditorSelection.create(
      state.selection.ranges.map(({
        anchor,
        head,
      }) => EditorSelection.range(move(anchor), move(head))),
      state.selection.mainIndex,
    ),
    scrollIntoView: true,
    userEvent: 'input.todo',
  });

  return true;
};

const archive: Command = (view) => {
  if (view.state.readOnly) {
    return false;
  }

  const before = view.state.doc.toString();
  const after = archiveFinished(before.split('\n'), getContext(view)).join('\n');

  if (before !== after) {
    view.dispatch({
      changes: getLineChanges(before, after),
      userEvent: 'input.todo',
    });
  }

  return true;
};

export const todoActions = {
  box: {
    label: 'Todo',
    key: 'Mod-Enter',
    run: runOnLines(toggleBox),
  },
  done: {
    label: 'Done',
    key: 'Alt-d',
    run: runOnLines(toggleDone),
  },
  cancelled: {
    label: 'Cancelled',
    key: 'Alt-c',
    run: runOnLines(toggleCancelled),
  },
  started: {
    label: 'Started',
    key: 'Alt-s',
    run: runOnLines(toggleStart),
  },
  archive: {
    label: 'Archive finished todos',
    key: 'Mod-Shift-a',
    run: archive,
  },
};
