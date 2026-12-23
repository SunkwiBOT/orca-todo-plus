import {
  Decoration,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type EditorView,
  type Range,
  type ViewUpdate,
} from '../../vendor/libraries.js';
import { LineKind, isArchive } from '../core/line.ts';
import { countTodos, renderStatistics } from '../core/statistics.ts';
import {
  analysis,
  getConfiguration,
  isAnalysisChanged,
} from './analysis.ts';

class StatisticsWidget extends WidgetType {
  constructor(private readonly text: string) {
    super();
  }

  override eq({
    text,
  }: StatisticsWidget): boolean {
    return text === this.text;
  }

  override toDOM(): HTMLElement {
    const element = document.createElement('span');

    element.className = 'todo-statistics';
    element.textContent = this.text;

    return element;
  }
}

const createDecorations = (view: EditorView): DecorationSet => {
  const {
    settings,
  } = getConfiguration(view.state);
  const {
    lines,
    statistics,
  } = view.state.field(analysis);
  const ranges: Range<Decoration>[] = [];

  for (const {
    from,
    to,
  } of view.visibleRanges) {
    for (let position = from; position <= to;) {
      const {
        number,
        from: start,
        to: end,
      } = view.state.doc.lineAt(position);
      const line = lines[number - 1];

      position = end + 1;

      if (!line || line.kind === LineKind.Blank) {
        continue;
      }

      ranges.push(Decoration.line({
        class: `todo-${line.kind}`,
      }).range(start));

      for (const mark of line.marks) {
        ranges.push(Decoration.mark({
          class: `todo-${mark.kind}`,
        }).range(start + mark.from, start + mark.to));
      }

      for (const code of line.codes) {
        ranges.push(Decoration.mark({
          class: 'todo-code',
        }).range(start + code.from, start + code.to));
      }

      for (const {
        specialIndex,
        from: tagStart,
        to: tagEnd,
      } of line.tags) {
        const isSpecial = specialIndex !== -1 && settings.tagBackgrounds.length > 0;

        const attributes = isSpecial
          ? {
              style: `--todo-tag-background: ${settings.tagBackgrounds[specialIndex % settings.tagBackgrounds.length]};` +
                `--todo-tag-foreground: ${settings.tagForegrounds[specialIndex % settings.tagForegrounds.length] ?? '#000'}`,
            }
          : undefined;

        ranges.push(
          Decoration.mark({
            class: isSpecial ? 'todo-tag-special' : 'todo-tag',
            attributes,
          })
            .range(start + tagStart, start + tagEnd),
        );
      }

      const totals = statistics.projects.get(number - 1);

      if (!totals || !settings.projectStatistics.isEnabled || countTodos(totals) === 0 || isArchive(line, settings)) {
        continue;
      }

      const text = renderStatistics(settings.projectStatistics.text, totals, settings);

      if (text) {
        ranges.push(Decoration.widget({
          widget: new StatisticsWidget(text),
          side: 1,
        }).range(end));
      }
    }
  }

  return Decoration.set(ranges, true);
};

export const highlight = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = createDecorations(view);
    }

    update(update: ViewUpdate): void {
      if (update.viewportChanged || isAnalysisChanged(update)) {
        this.decorations = createDecorations(update.view);
      }
    }
  },
  {
    decorations: ({
      decorations,
    }) => decorations,
  },
);
