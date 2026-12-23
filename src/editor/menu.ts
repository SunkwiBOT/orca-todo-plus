import { EditorSelection, EditorView } from '../../vendor/libraries.js';
import { LineKind, TagName } from '../core/line.ts';
import { analysis } from './analysis.ts';
import { getSelectedLines, todoActions } from './commands.ts';
import { isMac } from './platform.ts';

type MenuItemType = {
  label: string;
  key: string;
  run: (view: EditorView) => unknown;
  isChecked?: boolean;
  isDisabled?: boolean;
};

const MENU_MARGIN_PX = 4;

const KEY_NAMES: Record<string, string> = isMac
  ? {
      Mod: '⌘',
      Alt: '⌥',
      Shift: '⇧',
      Enter: '↩',
    }
  : {
      Mod: 'Ctrl',
    };

const formatKey = (key: string): string =>
  key.split('-').map((part) => KEY_NAMES[part] ?? (part.length === 1 ? part.toUpperCase() : part)).join(isMac ? '' : '+');

const runClipboard = (command: 'copy' | 'cut') => (view: EditorView): boolean => {
  view.focus();

  return document.execCommand(command);
};

const getMenuGroups = (view: EditorView): MenuItemType[][] => {
  const {
    state,
  } = view;
  const {
    lines,
  } = state.field(analysis);
  const selected = getSelectedLines(state).flatMap((number) => lines[number - 1] ?? []);
  const isEvery = (kind: LineKind) => selected.length > 0 && selected.every((line) => line.kind === kind);
  const pending = selected.filter(({
    kind,
  }) => kind === LineKind.Pending);
  const isStarted = pending.some(({
    tags,
  }) => tags.some(({
    name,
  }) => name === TagName.Started));

  return [
    [
      {
        ...todoActions.box,
        isChecked: isEvery(LineKind.Pending),
      },
      {
        ...todoActions.done,
        isChecked: isEvery(LineKind.Done),
      },
      {
        ...todoActions.cancelled,
        isChecked: isEvery(LineKind.Cancelled),
      },
      {
        ...todoActions.started,
        isChecked: isStarted,
        isDisabled: pending.length === 0,
      },
    ],
    [
      todoActions.archive,
    ],
    [
      {
        label: 'Cut',
        key: 'Mod-x',
        run: runClipboard('cut'),
      },
      {
        label: 'Copy',
        key: 'Mod-c',
        run: runClipboard('copy'),
      },

    ],
  ];
};

const createItem = (view: EditorView, menu: HTMLElement, item: MenuItemType): HTMLButtonElement => {
  const button = document.createElement('button');
  const label = document.createElement('span');
  const key = document.createElement('kbd');

  button.type = 'button';
  button.role = item.isChecked === undefined ? 'menuitem' : 'menuitemcheckbox';
  button.ariaDisabled = String(Boolean(item.isDisabled));

  if (item.isChecked !== undefined) {
    button.ariaChecked = String(item.isChecked);
  }

  label.textContent = item.label;
  key.textContent = formatKey(item.key);
  button.append(label, key);

  button.addEventListener('mousemove', () => button.focus());

  button.addEventListener('click', () => {
    if (item.isDisabled) {
      return;
    }

    menu.hidePopover();
    item.run(view);
  });

  return button;
};

const moveFocus = (menu: HTMLElement, event: KeyboardEvent): void => {
  const buttons = [
    ...menu.querySelectorAll('button'),
  ];
  const current = buttons.findIndex((button) => button === document.activeElement);

  const next = new Map([
    [
      'ArrowDown',
      current + 1,
    ],
    [
      'ArrowUp',
      current - 1,
    ],
    [
      'Home',
      0,
    ],
    [
      'End',
      -1,
    ],
  ]).get(event.key);

  if (event.key === 'Tab') {
    event.preventDefault();
  }

  if (next === undefined) {
    return;
  }

  event.preventDefault();
  buttons.at(next % buttons.length)?.focus();
};

const openMenu = (view: EditorView, x: number, y: number): void => {
  const menu = document.createElement('div');

  const groups = getMenuGroups(view).map((items) => {
    const group = document.createElement('div');

    group.role = 'group';
    group.append(...items.map((item) => createItem(view, menu, item)));

    return group;
  });

  menu.className = 'todo-menu';
  menu.role = 'menu';
  menu.ariaLabel = 'Todo actions';
  menu.popover = 'auto';
  menu.append(...groups);
  menu.addEventListener('keydown', (event) => moveFocus(menu, event));
  menu.addEventListener('contextmenu', (event) => event.preventDefault());

  menu.addEventListener('toggle', (event) => {
    if (event instanceof ToggleEvent && event.newState === 'closed') {
      menu.remove();
      view.focus();
    }
  });

  document.body.append(menu);
  menu.showPopover();

  const {
    width,
    height,
  } = menu.getBoundingClientRect();

  menu.style.left = `${Math.max(MENU_MARGIN_PX, Math.min(x, innerWidth - width - MENU_MARGIN_PX))}px`;
  menu.style.top = `${Math.max(MENU_MARGIN_PX, Math.min(y, innerHeight - height - MENU_MARGIN_PX))}px`;
  menu.querySelector('button')?.focus();
};

const placeCursor = (view: EditorView, event: MouseEvent): void => {
  const position = view.posAtCoords(event, false);
  const isSelected = view.state.selection.ranges.some(({
    from,
    to,
  }) => position >= from && position <= to);

  if (!isSelected) {
    view.dispatch({
      selection: EditorSelection.cursor(position),
    });
  }
};

export const contextMenu = EditorView.domEventHandlers({
  // ! With Shift, the browser would extend the selection to the click, and Paste would replace it.
  mousedown: (event, view) => {
    if (event.button !== 2 || !event.shiftKey) {
      return false;
    }

    view.focus();
    placeCursor(view, event);

    return true;
  },
  contextmenu: (event, view) => {
    // ! Orca blocks reading the clipboard here, so Shift leaves Orca's own menu, which can paste.
    if (view.state.readOnly || event.shiftKey) {
      return false;
    }

    placeCursor(view, event);
    openMenu(view, event.clientX, event.clientY);

    return true;
  },
});
