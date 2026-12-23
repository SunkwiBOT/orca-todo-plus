import type { HostResult } from 'orca/host';
import { ColorName, type SettingsType } from '../core/settings.ts';

type TypographyType = Pick<HostResult<'editor.readTypography'>, 'cssFontFamily' | 'fontSize' | 'lineHeight'>;

const STYLES = `
:root {
  color-scheme: dark;
  --todo-default-done: #a6e22e;
  --todo-default-cancelled: #f92672;
  --todo-default-code: #fd971f;
  --todo-default-comment: #8f8a78;
  --todo-default-project: #66d9ef;
  --todo-default-projectStatistics: #4694a3;
  --todo-default-tag: #e6db74;
}

:root.light {
  color-scheme: light;
  --todo-default-done: #3f7a00;
  --todo-default-cancelled: #c4003f;
  --todo-default-code: #a84f00;
  --todo-default-comment: #706b5a;
  --todo-default-project: #00708a;
  --todo-default-projectStatistics: #3a7a86;
  --todo-default-tag: #806400;
}

* { box-sizing: border-box; }

body {
  height: 100vh;
  margin: 0;
  overflow: hidden;
  color: var(--orca-foreground);
  background: var(--orca-background);
}

button { cursor: pointer; user-select: none; }

.cm-editor { height: 100%; }
.cm-editor.cm-focused { outline: none; }

.cm-editor .cm-scroller {
  font-family: var(--todo-font, var(--orca-font-mono, monospace));
  font-size: var(--todo-font-size, 13px);
  line-height: var(--todo-line-height, 1.5);
}

.cm-editor .cm-content { padding-block: 8px; caret-color: var(--orca-foreground); }
.cm-editor .cm-cursor { border-left-color: var(--orca-foreground); }
.cm-editor .cm-activeLine { background: color-mix(in srgb, var(--orca-foreground) 5%, transparent); }

.cm-editor .cm-selectionBackground,
.cm-editor.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground {
  background: color-mix(in srgb, var(--orca-ring) 35%, transparent);
}

.cm-editor .cm-selectionMatch { background: color-mix(in srgb, var(--orca-ring) 22%, transparent); }

.cm-editor .cm-gutters {
  color: var(--orca-muted-foreground);
  background: transparent;
  border: 0;
}

.cm-editor .cm-foldGutter .cm-gutterElement { padding-inline: 6px 4px; cursor: pointer; }

.cm-editor .cm-foldPlaceholder {
  margin-inline: 6px;
  padding-inline: 6px;
  color: var(--orca-muted-foreground);
  background: var(--orca-muted);
  border: 0;
}

.todo-done { color: var(--todo-done, var(--todo-default-done)); }
.todo-cancelled { color: var(--todo-cancelled, var(--todo-default-cancelled)); }
.todo-note { color: var(--todo-comment, var(--todo-default-comment)); }
.todo-project { color: var(--todo-project, var(--todo-default-project)); }
.todo-code { color: var(--todo-code, var(--todo-default-code)); }
.todo-tag { color: var(--todo-tag, var(--todo-default-tag)); }
.todo-bold { font-weight: bold; }
.todo-italic { font-style: italic; }
.todo-strikethrough { text-decoration: line-through; }

.todo-tag-special {
  color: var(--todo-tag-foreground);
  background: var(--todo-tag-background);
  border-radius: 2px;
}

.todo-statistics {
  margin-inline-start: 0.5em;
  color: var(--todo-projectStatistics, var(--todo-default-projectStatistics));
  font-size: 0.9em;
}

.cm-editor .cm-panels {
  color: var(--orca-foreground);
  background: var(--orca-card);
  border-color: var(--orca-border);
  font-family: var(--orca-font-sans, sans-serif);
}

.cm-editor .cm-panels-top { border-bottom: 1px solid var(--orca-border); }
.cm-editor .cm-panels-bottom { border-top: 1px solid var(--orca-border); }

.cm-editor .cm-textfield,
.cm-editor .cm-button {
  color: var(--orca-foreground);
  background: var(--orca-background);
  border: 1px solid var(--orca-border);
  border-radius: 4px;
}

.cm-tooltip.cm-tooltip-autocomplete {
  overflow: hidden;
  color: var(--orca-popover-foreground);
  background: var(--orca-popover);
  border: 1px solid var(--orca-border);
  border-radius: 6px;
}

.cm-tooltip.cm-tooltip-autocomplete > ul > li { padding: 3px 8px; }

.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected] {
  color: var(--orca-accent-foreground);
  background: var(--orca-accent);
}

.todo-footer {
  display: flex;
  gap: 14px;
  align-items: center;
  min-height: 26px;
  padding-inline: 10px;
  color: var(--orca-muted-foreground);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.todo-footer-statistics { position: relative; white-space: nowrap; }

.todo-footer-statistics:not([data-details=""]):hover::after {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 0;
  width: max-content;
  max-width: calc(100vw - 20px);
  padding: 4px 8px;
  color: var(--orca-popover-foreground);
  background: var(--orca-popover);
  border: 1px solid var(--orca-border);
  border-radius: 6px;
  white-space: normal;
  content: attr(data-details);
}

.cm-editor .cm-panels:has(.todo-footer) { z-index: 10; }

.todo-footer-message {
  flex: 1;
  overflow: hidden;
  color: var(--orca-foreground);
  text-align: end;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.todo-footer button {
  padding: 2px 6px;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 4px;
  font: inherit;
}

.todo-footer button:hover { color: var(--orca-accent-foreground); background: var(--orca-accent); }
.todo-footer button:focus-visible { outline: 2px solid var(--orca-ring); }
.todo-footer .todo-timer-late { color: var(--todo-cancelled, var(--todo-default-cancelled)); }

.todo-menu {
  inset: auto;
  min-width: 220px;
  margin: 0;
  padding: 4px;
  color: var(--orca-popover-foreground);
  background: var(--orca-popover);
  border: 1px solid var(--orca-border);
  border-radius: 8px;
  font: 13px var(--orca-font-sans, sans-serif);
}

.todo-menu [role="group"] + [role="group"] {
  margin-top: 4px;
  padding-top: 4px;
  border-top: 1px solid var(--orca-border);
}

.todo-menu button {
  display: flex;
  align-items: center;
  width: 100%;
  padding: 5px 8px;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 4px;
  outline: none;
  font: inherit;
}

.todo-menu button::before { width: 20px; text-align: start; content: ""; }
.todo-menu button[aria-checked="true"]::before { content: "✓"; }
.todo-menu button:focus { color: var(--orca-accent-foreground); background: var(--orca-accent); }
.todo-menu button[aria-disabled="true"] { color: var(--orca-muted-foreground); background: none; cursor: not-allowed; }
.todo-menu kbd { margin-inline-start: auto; padding-inline-start: 24px; color: var(--orca-muted-foreground); font: inherit; }

.todo-outline {
  width: min(420px, calc(100vw - 32px));
  margin-top: 12px;
  padding: 0;
  overflow: hidden;
  color: var(--orca-popover-foreground);
  background: var(--orca-popover);
  border: 1px solid var(--orca-border);
  border-radius: 8px;
  font: 13px var(--orca-font-sans, sans-serif);
}

.todo-outline::backdrop { background: transparent; }

.todo-outline input {
  width: 100%;
  padding: 10px 12px;
  color: inherit;
  background: none;
  border: 0;
  border-bottom: 1px solid var(--orca-border);
  font: inherit;
}

.todo-outline input:focus-visible { outline: 2px solid var(--orca-ring); outline-offset: -2px; border-radius: 7px 7px 0 0; }

.todo-outline ul { max-height: min(320px, 60vh); margin: 0; padding: 4px; overflow: auto; list-style: none; }
.todo-outline li { padding: 5px 8px; border-radius: 4px; cursor: pointer; }
.todo-outline li[aria-selected="true"] { color: var(--orca-accent-foreground); background: var(--orca-accent); }
.todo-outline li.todo-outline-empty { color: var(--orca-muted-foreground); background: none; cursor: default; }
`;

const setProperty = (name: string, value: string): void => {
  const {
    style,
  } = document.documentElement;

  if (value) {
    style.setProperty(name, value);
  } else {
    style.removeProperty(name);
  }
};

export const installStyles = (): void => {
  const element = document.createElement('style');

  element.textContent = STYLES;
  document.head.append(element);
};

export const applyColors = ({
  colors,
}: SettingsType): void => {
  for (const name of Object.values(ColorName)) {
    setProperty(`--todo-${name}`, colors[name]);
  }
};

export const applyTypography = ({
  cssFontFamily,
  fontSize,
  lineHeight,
}: TypographyType): void => {
  setProperty('--todo-font', cssFontFamily);
  setProperty('--todo-font-size', `${fontSize}px`);
  setProperty('--todo-line-height', lineHeight > 0 ? `${lineHeight}px` : '');
};
