export { autocompletion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
export { defaultKeymap, history, historyKeymap, indentLess, indentMore } from '@codemirror/commands';
export { codeFolding, foldGutter, foldKeymap, foldService, indentUnit } from '@codemirror/language';
export { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search';
export {
  Compartment,
  EditorSelection,
  EditorState,
  Facet,
  Prec,
  StateField,
  Transaction,
  type ChangeSpec,
  type Extension,
  type Range,
} from '@codemirror/state';
export {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  drawSelection,
  highlightActiveLine,
  highlightSpecialChars,
  keymap,
  showPanel,
  type Command,
  type DecorationSet,
  type Panel,
  type ViewUpdate,
} from '@codemirror/view';
export { diff3Merge, diffIndices } from 'node-diff3';
