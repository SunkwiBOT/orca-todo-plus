import {
  Facet,
  StateField,
  type EditorState,
  type ViewUpdate,
} from '../../vendor/libraries.js';
import {
  createLineParser,
  type LineParserType,
  type LineType,
} from '../core/line.ts';
import { computeStatistics, type StatisticsType } from '../core/statistics.ts';
import type { SettingsType } from '../core/settings.ts';

type ConfigurationType = {
  settings: SettingsType;
  parse: LineParserType;
};

type AnalysisType = {
  lines: LineType[];
  statistics: StatisticsType;
};

export const createConfiguration = (settings: SettingsType): ConfigurationType => ({
  settings,
  parse: createLineParser(settings),
});

export const configuration = Facet.define<ConfigurationType, ConfigurationType | null>({
  combine: ([
    value,
  ]) => value ?? null,
});

export const getConfiguration = (state: EditorState): ConfigurationType => {
  const value = state.facet(configuration);

  if (!value) {
    throw new Error('The editor has no configuration');
  }

  return value;
};

export const isAnalysisChanged = ({
  docChanged,
  startState,
  state,
}: Pick<ViewUpdate, 'docChanged' | 'startState' | 'state'>) =>
  docChanged || startState.facet(configuration) !== state.facet(configuration);

const analyze = (state: EditorState): AnalysisType => {
  const {
    settings,
    parse,
  } = getConfiguration(state);
  const lines = Array.from(state.doc.iterLines(), parse);

  return {
    lines,
    statistics: computeStatistics(lines, settings),
  };
};

export const analysis = StateField.define<AnalysisType>({
  create: analyze,
  update: (value, transaction) => (isAnalysisChanged(transaction) ? analyze(transaction.state) : value),
});
