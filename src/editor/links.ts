import { EditorView } from '../../vendor/libraries.js';
import { describeError } from '../core/text.utils.ts';
import { showMessage } from './footer.ts';

const LINK_PATTERN = /(?:https?|file):\/\/[^\s<>"')]+/g;

const openLink = async (link: string): Promise<void> => {
  const url = new URL(link);

  if (url.protocol !== 'file:') {
    await orca.shell?.openExternal(url.href);

    return;
  }

  const path = decodeURIComponent(url.pathname).replace(/^\/(?=[a-z]:)/i, '');

  await orca.plugin.request('file.open', {
    path,
    line: Number(url.hash.slice(1)) || 1,
  });
};

export const links = EditorView.domEventHandlers({
  mousedown: (event, view) => {
    if (event.button !== 0 || !(event.ctrlKey || event.metaKey)) {
      return false;
    }

    const position = view.posAtCoords(event);

    if (position === null) {
      return false;
    }

    const {
      text,
      from,
    } = view.state.doc.lineAt(position);

    const link = Array.from(text.matchAll(LINK_PATTERN)).find(({
      index,
      0: match,
    }) =>
      position >= from + index && position <= from + index + match.length);

    if (!link) {
      return false;
    }

    openLink(link[0]).catch((e: unknown) => showMessage(view, describeError(e)));

    return true;
  },
});
