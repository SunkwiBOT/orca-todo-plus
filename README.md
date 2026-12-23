# Todo+ for Orca

Todo files in color in [Orca](https://orca.dev), with shortcuts, an archive, time tracking and statistics, plus a panel that lists the `TODO` comments in your code.

This is an unofficial port of [Todo+](https://github.com/fabiospampinato/vscode-todo-plus), the VS Code extension by Fabio Spampinato. Files are the same, so you can open them in both. It is not made or endorsed by its author.

![A todo file in Orca, beside the panel that lists code comments](docs/panel.png)

## Install

In Orca, open **Settings → Plugins** and search for **Todo+ for Orca**, or run:

```sh
orca plugin install SunkwiBOT/orca-todo-plus
```

Needs Orca 1.4.257 or later, on the desktop.

## Todo files

These open in Todo+: files named `TODO`, `TODOS` or `todolist.txt`, and files ending in `.todo`, `.todos`, `.task`, `.tasks` or `.taskpaper`. The **Source** button on the tab goes back to the plain text editor.

```
Website:
  ☐ Write the home page @high @2h
  ☐ Pick a font @started(26-12-23 10:42)
  ✔ Buy the domain @done(26-12-22 18:05)
  ✘ Add a blog @cancelled(26-12-22 18:06)
  Any other line is a note
```

| Shortcut | What it does |
| --- | --- |
| `Ctrl+Enter` or `Alt+Enter` | Turn the line into a todo, or back into text |
| `Alt+D` | Mark as done |
| `Alt+C` | Mark as cancelled |
| `Alt+S` | Start: a timer runs at the bottom, and `@lasted` is added when you finish |
| `Ctrl+Shift+A` | Move finished todos to the archive |
| `Ctrl+Shift+O` | Go to a project |
| `Ctrl+click` | Open a link |

Right-click a line for the same actions. `Shift` + right-click opens Orca's own menu, with **Paste**.

On macOS, use `Cmd` for `Ctrl` and `Option` for `Alt`.

- **Projects** are lines that end with `:`. They show how many todos are left and the time they should take, and they fold.
- **Tags** start with `@`. `@critical`, `@high`, `@low` and `@today` are drawn as colored labels. Type `@` to complete one.
- **Estimates** are tags such as `@2h30m` or `@est(1 day and 2 hours)`.
- **Formatting**: `*bold*`, `_italic_`, `~strikethrough~` and `` `code` ``.
- **Symbols**: `- ❍ ❑ ■ ⬜ □ ☐ ▪ ▫ – — ≡ → › [] [ ]` for pending, `✔ ✓ ☑ + [x] [X] [+]` for done and `✘ x X [-]` for cancelled.

When an agent changes the file while you are typing in it, both changes are kept.

## Panel

The **Todo+** panel in the right sidebar has two tabs:

- **Files**: every todo file of the workspace, with its projects and todos.
- **Comments**: comments such as `// TODO`, `# FIXME` or `<!-- NOTE -->` in your code, grouped by type and file.

Click an item to open its file at that line. Files that Git ignores are left out of **Comments**, and only the first items of very large projects are shown.

**Todo: Open**, in the command palette, opens the todo file at the root of the workspace, or creates it.

## Settings

Symbols, colors, tags, date formats, archive, statistics and comment types can be changed in **Settings → Plugins → Todo+ for Orca**. Most keep the names and default values of Todo+.

## What is different from Todo+

- Archiving never removes a project that still has notes.
- **Todo: Open Embedded** is gone: the **Comments** tab replaces it.
- Only uppercase comment types are listed. A setting brings lowercase ones back.
- Colors have a second set, made for light themes.
- Statistics are turned on or off, not shown by a JavaScript condition.
- The panel only lists workspaces on this computer. Todo files on remote hosts still open in color.
- The panel cannot show only the comments of the file you are in: Orca does not tell plugins which file that is.
- On Windows, clicking a code comment opens the file but does not go to the line.

## Access

Orca asks you to approve full access, because listing todos means reading the files of your workspace. The plugin runs `git ls-files` to skip ignored files and Orca's own command to open a file at a line. It only writes the todo file you edit, and the one **Todo: Open** creates. It makes no network request and collects nothing.

## Build

There is no build step: Orca runs the TypeScript files as they are. `vendor/libraries.js` holds [CodeMirror](https://codemirror.net) and [node-diff3](https://github.com/bhousel/node-diff3), both MIT. To update it:

```sh
bun install
bun run build:vendor
```

## License

[MIT](LICENSE). Todo+ is © Fabio Spampinato.
