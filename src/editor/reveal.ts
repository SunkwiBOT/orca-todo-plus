import { EditorSelection, EditorView } from '../../vendor/libraries.js';
import type { RevealType } from '../protocol.ts';

const TOP_MARGIN_PX = 40;

export const goToLine = (view: EditorView, line: number): void => {
  const {
    from,
    to,
  } = view.state.doc.line(Math.min(line, view.state.doc.lines));

  view.dispatch({
    selection: EditorSelection.cursor(to),
    effects: EditorView.scrollIntoView(from, {
      y: 'nearest',
      yMargin: TOP_MARGIN_PX,
    }),
  });
  view.focus();
};

// ! An editor never learns which file it shows, so the text of the line tells whether it is the right one.
const revealLine = (view: EditorView, {
  line,
  text,
}: RevealType): void => {
  if (line <= view.state.doc.lines && view.state.doc.line(line).text === text) {
    goToLine(view, line);
  }
};

export const followReveals = async (view: EditorView): Promise<void> => {
  orca.plugin.on('reveal.requested', (reveal) => revealLine(view, reveal));

  const reveal = await orca.plugin.request('reveal.take');

  if (reveal) {
    revealLine(view, reveal);
  }
};
