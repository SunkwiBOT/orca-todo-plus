import {
  Compartment,
  EditorState,
  EditorView,
  Transaction,
  defaultKeymap,
  drawSelection,
  foldKeymap,
  highlightActiveLine,
  highlightSelectionMatches,
  highlightSpecialChars,
  history,
  historyKeymap,
  indentUnit,
  keymap,
  search,
  searchKeymap,
  type Extension,
} from '../../vendor/libraries.js';
import { TAB_WIDTH } from '../core/line.ts';
import { readDefaults, readSettings } from '../core/settings.ts';
import { describeError } from '../core/text.utils.ts';
import {
  analysis,
  configuration,
  createConfiguration,
} from './analysis.ts';
import { getLineChanges } from './changes.ts';
import { tagCompletion } from './completion.ts';
import { folding } from './folding.ts';
import { footer, showMessage } from './footer.ts';
import { highlight } from './highlight.ts';
import { todoKeys } from './keys.ts';
import { links } from './links.ts';
import { contextMenu } from './menu.ts';
import { followReveals } from './reveal.ts';
import {
  getDocument,
  getLineBreak,
  mergeTexts,
} from './sync.ts';
import {
  applyColors,
  applyTypography,
  installStyles,
} from './theme.ts';

const MANIFEST_URL = new URL('../../orca-plugin.json', import.meta.url);

const settingsCompartment = new Compartment();
const readOnlyCompartment = new Compartment();
const orcaDocument = getDocument();

const loadSettings = async (): Promise<Extension> => {
  const manifest = await fetch(MANIFEST_URL);
  const settings = readSettings(await orca.settings.get(), readDefaults(await manifest.json()));

  applyColors(settings);

  return [
    configuration.of(createConfiguration(settings)),
    indentUnit.of(settings.indentation),
  ];
};

installStyles();

const [
  settings,
  typography,
  session,
] = await Promise.all([
  loadSettings(),
  orca.host.call('editor.readTypography'),
  orcaDocument.session<string>({
    merge: mergeTexts,
  }),
]);

applyTypography(typography);

let lineBreak = getLineBreak(session.value);

const view = new EditorView({
  parent: document.body,
  state: EditorState.create({
    doc: session.value,
    extensions: [
      settingsCompartment.of(settings),
      readOnlyCompartment.of(EditorState.readOnly.of(session.readOnly)),
      EditorState.tabSize.of(TAB_WIDTH),
      EditorState.allowMultipleSelections.of(true),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({
        'aria-label': 'Todo file',
      }),
      analysis,
      highlight,
      history(),
      drawSelection(),
      highlightActiveLine(),
      highlightSpecialChars(),
      highlightSelectionMatches(),
      search({
        top: true,
      }),
      folding,
      tagCompletion,
      links,
      contextMenu,
      footer,
      todoKeys,
      keymap.of([
        ...searchKeymap,
        ...historyKeymap,
        ...foldKeymap,
        ...defaultKeymap,
      ]),
      EditorView.updateListener.of(({
        docChanged,
        transactions,
        state,
      }) => {
        const isOutside = transactions.some((transaction) => transaction.annotation(Transaction.remote));

        if (docChanged && !isOutside) {
          session.change(state.doc.sliceString(0, state.doc.length, lineBreak));
        }
      }),
    ],
  }),
});

session.onReplace((text) => {
  lineBreak = getLineBreak(text);

  view.dispatch({
    changes: getLineChanges(view.state.doc.toString(), text.replace(/\r\n?/g, '\n')),
    annotations: [
      Transaction.remote.of(true),
      Transaction.addToHistory.of(false),
    ],
  });
});

orcaDocument.onDidChange(({
  readOnly,
}) => {
  if (readOnly === view.state.readOnly) {
    return;
  }

  view.dispatch({
    effects: readOnlyCompartment.reconfigure(EditorState.readOnly.of(readOnly)),
  });
});

const showError = (e: unknown): void => showMessage(view, describeError(e));

orca.settings.onDidChange(() => {
  loadSettings()
    .then((extension) => view.dispatch({
      effects: settingsCompartment.reconfigure(extension),
    }))
    .catch(showError);
});

orca.on('editor.typography.changed', (next) => {
  applyTypography(next);
  view.requestMeasure();
});

view.focus();

await followReveals(view).catch(showError);
