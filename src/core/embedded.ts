import { escapeRegExp, splitLines } from './text.utils.ts';
import type { SettingsType } from './settings.ts';

export type CommentType = {
  type: string;
  message: string;
  text: string;
  line: number;
  column: number;
};

const COMMENT_END = /\s*(?:\*\/|-->|--\}\}|\}\}|!\}).*$/;

const BEFORE_TYPE = String.raw`(?<!:)(?:<!-- *)?(?:#|// @|//|/\*+|<!--|--|\* @|\{!|\{\{!--|\{\{!) *(`;
const AFTER_TYPE = String.raw`)(?:\s*\([^)]+\))?:?(?!\w)(?: *-->| *\*/| *!}| *--}}| *}}|(?= *(?:[^:]//|/\*+|<!--|@|--|\{!|\{\{!--|\{\{!))|((?: [^\n@]*?)(?=(?:[^:]//|/\*+|<!--|@|--(?!>)|\{!|\{\{!--|\{\{!))|(?: +[^@\n]+)?))`;

export const createCommentFinder = ({
  embedded,
}: SettingsType): ((content: string) => CommentType[]) => {
  if (embedded.types.length === 0) {
    return () => [];
  }

  const types = embedded.types.map(escapeRegExp).join('|');
  const flags = embedded.ignoreCase ? 'i' : '';
  const anyType = new RegExp(types, flags);
  const comment = new RegExp(`${BEFORE_TYPE}${types}${AFTER_TYPE}`, `g${flags}`);

  return (content) => {
    if (!anyType.test(content)) {
      return [];
    }

    return splitLines(content).flatMap((text, index) => {
      if (!anyType.test(text)) {
        return [];
      }

      return Array.from(text.matchAll(comment), (match) => ({
        type: (match[1] ?? '').toUpperCase(),
        message: (match[2] ?? '').replace(COMMENT_END, '').trim(),
        text: text.trim(),
        line: index + 1,
        column: match.index + 1,
      }));
    });
  };
};
