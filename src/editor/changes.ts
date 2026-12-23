import { diffIndices, type ChangeSpec } from '../../vendor/libraries.js';

export const getTextChange = (before: string, after: string, offset = 0) => {
  const shortest = Math.min(before.length, after.length);

  let start = 0;
  let end = 0;

  while (start < shortest && before[start] === after[start]) {
    start += 1;
  }
  while (end < shortest - start && before.at(-1 - end) === after.at(-1 - end)) {
    end += 1;
  }

  return {
    from: offset + start,
    to: offset + before.length - end,
    insert: after.slice(start, after.length - end),
  };
};

// ! One change per group of lines keeps the cursor and the undo history right between the groups.
export const getLineChanges = (before: string, after: string): ChangeSpec[] => {
  const beforeLines = before.split('\n');
  const starts: number[] = [];

  let position = 0;

  for (const line of beforeLines) {
    starts.push(position);
    position += line.length + 1;
  }

  const getStart = (line: number): number => starts[line] ?? before.length;

  return diffIndices(beforeLines, after.split('\n')).flatMap(({
    buffer1,
    buffer2Content,
  }): ChangeSpec[] => {
    const [
      first,
      count,
    ] = buffer1;
    const next = first + count;
    const isAtEnd = next >= beforeLines.length;
    const insert = buffer2Content.join('\n');

    if (count === buffer2Content.length) {
      return buffer2Content.map((line, index) =>
        getTextChange(beforeLines[first + index] ?? '', line, getStart(first + index)));
    }

    if (count > 0 && buffer2Content.length > 0) {
      return [
        {
          from: getStart(first),
          to: isAtEnd ? before.length : getStart(next) - 1,
          insert,
        },
      ];
    }

    if (count === 0) {
      return [
        isAtEnd
          ? {
              from: before.length,
              insert: `\n${insert}`,
            }
          : {
              from: getStart(first),
              insert: `${insert}\n`,
            },
      ];
    }

    return [
      isAtEnd
        ? {
            from: Math.max(0, getStart(first) - 1),
            to: before.length,
          }
        : {
            from: getStart(first),
            to: getStart(next),
          },
    ];
  });
};
