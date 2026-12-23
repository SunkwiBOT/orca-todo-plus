import type { JsonValue } from 'orca/host';
import { DurationFormat } from './duration.utils.ts';
import { SYMBOL_PATTERN } from './symbols.ts';
import { splitList } from './text.utils.ts';

export enum ColorName {
  Done = 'done',
  Cancelled = 'cancelled',
  Code = 'code',
  Comment = 'comment',
  Project = 'project',
  ProjectStatistics = 'projectStatistics',
  Tag = 'tag',
}

export type SettingValuesType = Record<string, JsonValue>;

export type StampType = {
  time: boolean;
  format: string;
};

export type SettingsType = {
  symbols: {
    box: string;
    done: string;
    cancelled: string;
  };
  indentation: string;
  tagNames: string[];
  isFormatted: boolean;
  archive: {
    name: string;
    removeEmptyProjects: boolean;
    emptyLines: number;
    projectTag: boolean;
    projectSeparator: string;
    sortByDate: boolean;
  };
  created: StampType & {
    isEnabled: boolean;
  };
  started: StampType;
  finished: StampType & {
    isEnabled: boolean;
  };
  elapsed: {
    isEnabled: boolean;
    format: DurationFormat;
  };
  estimateFormat: DurationFormat;
  hasTimer: boolean;
  projectStatistics: {
    isEnabled: boolean;
    text: string;
  };
  fileStatistics: {
    isEnabled: boolean;
    ignoreArchive: boolean;
    text: string;
    details: string;
  };
  colors: Record<ColorName, string>;
  tagBackgrounds: string[];
  tagForegrounds: string[];
  file: {
    name: string;
    defaultContent: string;
    excludedFolders: string[];
  };
  embedded: {
    types: string[];
    ignoreCase: boolean;
    groupByType: boolean;
    groupByFile: boolean;
    wholeLine: boolean;
  };
};

type ManifestType = {
  contributes: {
    settings: {
      key: string;
      default: JsonValue;
    }[];
  };
};

const INDENTATIONS = new Map([
  [
    '2',
    '  ',
  ],
  [
    '4',
    '    ',
  ],
  [
    'tab',
    '\t',
  ],
]);

const DURATION_FORMATS = new Map<string, DurationFormat>(
  Object.values(DurationFormat).map((format) => [
    format,
    format,
  ]),
);

const isText = (value: JsonValue | undefined) => typeof value === 'string';
const isFlag = (value: JsonValue | undefined) => typeof value === 'boolean';
const isNumber = (value: JsonValue | undefined) => typeof value === 'number';

// ! The tag that holds a date ends at the first parenthesis.
const removeParentheses = (format: string): string => format.replace(/[()]/g, '');

export const readDefaults = (manifest: ManifestType): SettingValuesType =>
  Object.fromEntries(manifest.contributes.settings.map((setting) => [
    setting.key,
    setting.default,
  ]));

// ! Orca returns stored values unchecked, so a value from another version can have any type.
export const readSettings = (values: SettingValuesType, defaults: SettingValuesType): SettingsType => {
  const read = <T extends JsonValue>(key: string, isValid: (value: JsonValue | undefined) => value is T): T => {
    const value = values[key];

    if (isValid(value)) {
      return value;
    }

    const fallback = defaults[key];

    if (!isValid(fallback)) {
      throw new Error(`Setting "${key}" has no valid default`);
    }

    return fallback;
  };

  const choose = <T>(key: string, choices: ReadonlyMap<string, T>): T => {
    const isChoice = (value: JsonValue | undefined): value is string => isText(value) && choices.has(value);
    const choice = choices.get(read(key, isChoice));

    if (choice === undefined) {
      throw new Error(`Setting "${key}" has no valid default`);
    }

    return choice;
  };

  const text = (key: string) => read(key, isText);
  const flag = (key: string) => read(key, isFlag);
  const list = (key: string) => splitList(text(key));
  const color = (name: ColorName) => text(`colors.${name}`).trim();

  const isArchiveName = (value: JsonValue | undefined): value is string =>
    isText(value) && value.trim() !== '' && !SYMBOL_PATTERN.test(value.trimStart());

  return {
    symbols: {
      box: text('symbols.box'),
      done: text('symbols.done'),
      cancelled: text('symbols.cancelled'),
    },
    indentation: choose('indentation', INDENTATIONS),
    tagNames: list('tags.names'),
    isFormatted: flag('formatting.enabled'),
    archive: {
      name: read('archive.name', isArchiveName).trim(),
      removeEmptyProjects: flag('archive.remove.emptyProjects'),
      emptyLines: read('archive.remove.emptyLines', isNumber),
      projectTag: flag('archive.project.enabled'),
      projectSeparator: text('archive.project.separator'),
      sortByDate: flag('archive.sortByDate'),
    },
    created: {
      isEnabled: flag('timekeeping.created.enabled'),
      time: flag('timekeeping.created.time'),
      format: removeParentheses(text('timekeeping.created.format')),
    },
    started: {
      time: flag('timekeeping.started.time'),
      format: removeParentheses(text('timekeeping.started.format')),
    },
    finished: {
      isEnabled: flag('timekeeping.finished.enabled'),
      time: flag('timekeeping.finished.time'),
      format: removeParentheses(text('timekeeping.finished.format')),
    },
    elapsed: {
      isEnabled: flag('timekeeping.elapsed.enabled'),
      format: choose('timekeeping.elapsed.format', DURATION_FORMATS),
    },
    estimateFormat: choose('timekeeping.estimate.format', DURATION_FORMATS),
    hasTimer: flag('timer.enabled'),
    projectStatistics: {
      isEnabled: flag('statistics.project.enabled'),
      text: text('statistics.project.text'),
    },
    fileStatistics: {
      isEnabled: flag('statistics.file.enabled'),
      ignoreArchive: flag('statistics.file.ignoreArchive'),
      text: text('statistics.file.text'),
      details: text('statistics.file.details'),
    },
    colors: {
      [ColorName.Done]: color(ColorName.Done),
      [ColorName.Cancelled]: color(ColorName.Cancelled),
      [ColorName.Code]: color(ColorName.Code),
      [ColorName.Comment]: color(ColorName.Comment),
      [ColorName.Project]: color(ColorName.Project),
      [ColorName.ProjectStatistics]: color(ColorName.ProjectStatistics),
      [ColorName.Tag]: color(ColorName.Tag),
    },
    tagBackgrounds: list('colors.tags.background'),
    tagForegrounds: list('colors.tags.foreground'),
    file: {
      name: text('file.name').trim(),
      defaultContent: text('file.defaultContent'),
      excludedFolders: list('file.exclude'),
    },
    embedded: {
      types: list('embedded.types'),
      ignoreCase: flag('embedded.ignoreCase'),
      groupByType: flag('embedded.groupByType'),
      groupByFile: flag('embedded.groupByFile'),
      wholeLine: flag('embedded.wholeLine'),
    },
  };
};
