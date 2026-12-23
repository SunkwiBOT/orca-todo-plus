import {
  EditorView,
  Prec,
  indentLess,
  indentMore,
  keymap,
  type Command,
  type Extension,
} from '../../vendor/libraries.js';
import { todoActions } from './commands.ts';
import { isMac } from './platform.ts';
import { getConfiguration } from './analysis.ts';
import { openOutline } from './outline.ts';

const ALT_COMMANDS: Record<string, Command> = {
  KeyD: todoActions.done.run,
  KeyC: todoActions.cancelled.run,
  KeyS: todoActions.started.run,
};

// ! On macOS, Option+D types "∂", so the key is only known by its position.
const macAltKeys = EditorView.domEventHandlers({
  keydown: ({
    altKey,
    ctrlKey,
    metaKey,
    shiftKey,
    code,
  }, view) => {
    if (!altKey || ctrlKey || metaKey || shiftKey) {
      return false;
    }

    return ALT_COMMANDS[code]?.(view) ?? false;
  },
});

const insertIndentation: Command = (view) => {
  const {
    state,
  } = view;

  if (state.readOnly) {
    return false;
  }
  if (state.selection.ranges.some(({
    empty,
  }) => !empty)) {
    return indentMore(view);
  }

  view.dispatch(state.replaceSelection(getConfiguration(state).settings.indentation), {
    scrollIntoView: true,
    userEvent: 'input',
  });

  return true;
};

export const todoKeys: Extension = [
  isMac ? Prec.highest(macAltKeys) : [],
  Prec.highest(
    keymap.of([
      ...Object.values(todoActions),
      {
        key: 'Alt-Enter',
        run: todoActions.box.run,
      },
      {
        key: 'Mod-Shift-o',
        run: openOutline,
      },
    ]),
  ),
  keymap.of([
    {
      key: 'Tab',
      run: insertIndentation,
      shift: indentLess,
    },
  ]),
];
