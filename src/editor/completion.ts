import {
  autocompletion,
  type CompletionContext,
  type CompletionResult,
} from '../../vendor/libraries.js';
import { TIMEKEEPING_TAGS, TagName } from '../core/line.ts';
import { analysis, getConfiguration } from './analysis.ts';

const isGeneratedTag = (name: string): boolean =>
  TIMEKEEPING_TAGS.has(name) || name === TagName.Estimate || name === TagName.Project || /^\d|\//.test(name);

const completeTags = (context: CompletionContext): CompletionResult | null => {
  const typed = context.matchBefore(/@[^\s@(]*$/);

  if (!typed || /[a-z0-9]/i.test(context.state.sliceDoc(typed.from - 1, typed.from))) {
    return null;
  }

  const {
    tagNames,
  } = getConfiguration(context.state).settings;
  const line = context.state.doc.lineAt(context.pos).number - 1;
  const names = new Set(tagNames);

  for (const [
    index,
    {
      tags,
    },
  ] of context.state.field(analysis).lines.entries()) {
    for (const {
      name,
      from,
    } of tags) {
      const isTyped = index === line && context.state.doc.line(line + 1).from + from === typed.from;

      if (!isTyped && !isGeneratedTag(name)) {
        names.add(name);
      }
    }
  }

  return {
    from: typed.from,
    options: Array.from(names, (name) => ({
      label: `@${name}`,
      apply: `@${name} `,
    })),
  };
};

export const tagCompletion = autocompletion({
  override: [
    completeTags,
  ],
  icons: false,
});
