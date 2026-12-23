export type SpanType = {
  from: number;
  to: number;
};

const LINE_BREAK = /\r\n|\r|\n/;

export const escapeRegExp = (text: string): string => text.replace(/[\\^$.*+?()[\]{}|]/g, String.raw`\$&`);

export const splitList = (text: string): string[] => text.split(',').map((item) => item.trim()).filter(Boolean);

export const splitLines = (text: string): string[] => text.split(LINE_BREAK);

export const matchSpans = (text: string, pattern: RegExp): SpanType[] =>
  Array.from(text.matchAll(pattern), (match) => ({
    from: match.index,
    to: match.index + match[0].length,
  }));

export const isInside = (position: number, spans: readonly SpanType[]): boolean =>
  spans.some(({
    from,
    to,
  }) => position >= from && position < to);

export const describeError = (e: unknown): string => (e instanceof Error ? e.message : String(e));
