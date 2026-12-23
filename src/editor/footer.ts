import {
  EditorSelection,
  EditorView,
  showPanel,
  type EditorState,
  type Panel,
} from '../../vendor/libraries.js';
import { parseDate } from '../core/date.utils.ts';
import { DurationFormat, formatDuration } from '../core/duration.utils.ts';
import { LineKind, TagName } from '../core/line.ts';
import {
  countTodos,
  getEstimate,
  renderStatistics,
} from '../core/statistics.ts';
import {
  analysis,
  getConfiguration,
  isAnalysisChanged,
} from './analysis.ts';
import { openOutline } from './outline.ts';

type StartedType = {
  line: number;
  startedAt: number;
  estimate: number;
  text: string;
};

const MESSAGE_DURATION_MS = 5000;
const MESSAGE_EVENT = 'todo-message';

export const showMessage = (view: EditorView, message: string): void => {
  view.dom.dispatchEvent(new CustomEvent(MESSAGE_EVENT, {
    detail: message,
  }));
};

const findStarted = (state: EditorState): StartedType | null => {
  const {
    settings,
  } = getConfiguration(state);

  if (!settings.hasTimer) {
    return null;
  }

  for (const [
    index,
    line,
  ] of state.field(analysis).lines.entries()) {
    const value = line.kind === LineKind.Pending
      ? line.tags.find(({
        name,
      }) => name === TagName.Started)?.value
      : null;
    const startedAt = value ? parseDate(value, settings.started.format) : null;

    if (startedAt) {
      return {
        line: index + 1,
        startedAt: startedAt.getTime(),
        estimate: getEstimate(line),
        text: state.doc.line(index + 1).text.trim(),
      };
    }
  }

  return null;
};

const createButton = (className: string, onClick: () => void): HTMLButtonElement => {
  const button = document.createElement('button');

  button.type = 'button';
  button.className = className;
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', onClick);

  return button;
};

const createFooter = (view: EditorView): Panel => {
  const dom = document.createElement('div');
  const statistics = document.createElement('span');
  const message = document.createElement('span');

  let started: StartedType | null = null;
  let messageTimer: ReturnType<typeof setTimeout> | undefined;

  const timer = createButton('todo-timer', () => {
    if (!started) {
      return;
    }

    view.dispatch({
      selection: EditorSelection.cursor(view.state.doc.line(started.line).to),
      scrollIntoView: true,
    });
    view.focus();
  });

  const outline = createButton('todo-outline-button', () => openOutline(view));

  const renderTimer = (): void => {
    timer.hidden = !started;

    if (!started) {
      return;
    }

    const elapsed = (Date.now() - started.startedAt) / 1000;
    const seconds = started.estimate ? started.estimate - elapsed : elapsed;

    timer.textContent = `⏱ ${formatDuration(seconds, DurationFormat.Clock)}`;
    timer.classList.toggle('todo-timer-late', seconds < 0);
  };

  const render = (): void => {
    const {
      settings,
    } = getConfiguration(view.state);
    const {
      file,
    } = view.state.field(analysis).statistics;
    const isShown = settings.fileStatistics.isEnabled && countTodos(file) > 0;

    started = findStarted(view.state);
    timer.ariaLabel = started ? `Go to ${started.text}` : null;
    statistics.textContent = isShown ? renderStatistics(settings.fileStatistics.text, file, settings) : '';
    statistics.dataset.details = isShown ? renderStatistics(settings.fileStatistics.details, file, settings) : '';
    renderTimer();
  };

  const onMessage = (event: Event): void => {
    if (!(event instanceof CustomEvent)) {
      return;
    }

    message.textContent = String(event.detail);
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => message.replaceChildren(), MESSAGE_DURATION_MS);
  };

  const interval = setInterval(renderTimer, 1000);

  dom.className = 'todo-footer';
  statistics.className = 'todo-footer-statistics';
  message.className = 'todo-footer-message';
  message.role = 'status';
  outline.textContent = 'Projects';
  dom.append(statistics, timer, message, outline);
  render();

  return {
    dom,
    mount: () => view.dom.addEventListener(MESSAGE_EVENT, onMessage),
    update: (update) => {
      if (isAnalysisChanged(update)) {
        render();
      }
    },
    destroy: () => {
      view.dom.removeEventListener(MESSAGE_EVENT, onMessage);
      clearInterval(interval);
      clearTimeout(messageTimer);
    },
  };
};

export const footer = showPanel.of(createFooter);
