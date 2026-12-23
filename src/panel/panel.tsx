import {
  Button,
  Callout,
  EmptyState,
  IconButton,
  Input,
  Row,
  Spinner,
  Stack,
  Tab,
  Tabs,
  Text,
  Tree,
  atom,
  on,
  plugin,
  read,
  set,
  settings,
  update,
  type PanelContext,
} from 'orca';
import { describeError } from '../core/text.utils.ts';
import {
  WorkspaceStatus,
  type TreeAnswerType,
  type TreeNodeType,
} from '../protocol.ts';

enum View {
  Files = 'files',
  Comments = 'comments',
}

type FailureType = {
  title: string;
  message: string;
  retry: () => Promise<void>;
};

type TodoTreePropsType = {
  shownView: View;
};

const REFRESH_INTERVAL_MS = 10_000;
const FILTER_DELAY_MS = 200;
const LOAD_FAILURE = 'Could not list the todos';
const OPEN_FAILURE = 'Could not open the file';

const UNAVAILABLE_TEXT = {
  [WorkspaceStatus.None]: {
    title: 'No workspace open',
    description: 'Open one to see its todos.',
  },
  [WorkspaceStatus.Remote]: {
    title: 'Remote workspace',
    description: 'This panel lists the todos of workspaces on this computer. Todo files still open in color.',
  },
};

const view = atom<View>('view', View.Files, {
  persist: 'plugin',
});
const filter = atom('');
const answers = atom<Partial<Record<View, TreeAnswerType>>>({});
const collapsed = atom<readonly string[]>('collapsed', [], {
  persist: 'workspace',
});
const failure = atom<FailureType | null>(null);

let workspaceId: string | null | undefined;
let isLoading = false;
let latestRequest = 0;
let filterTimer: ReturnType<typeof setTimeout> | undefined;

const attempt = async (title: string, action: () => Promise<void>): Promise<void> => {
  try {
    await action();
    update(failure, (previous) => (previous?.title === title ? null : previous));
  } catch (e: unknown) {
    set(failure, {
      title,
      message: describeError(e),
      retry: () => attempt(title, action),
    });
  }
};

const load = async (request: number): Promise<void> => {
  const shownView = read(view);
  const input = {
    filter: read(filter),
  };

  const answer = shownView === View.Files
    ? await plugin.request('files.list', input)
    : await plugin.request('comments.list', input);

  if (request === latestRequest) {
    update(answers, (previous) => ({
      ...previous,
      [shownView]: answer,
    }));
  }
};

const loadLatest = (): Promise<void> => {
  const request = latestRequest;

  return attempt(LOAD_FAILURE, () => load(request));
};

// ! One request runs at a time: a slow answer is kept, and a newer request runs after it.
const refresh = async (): Promise<void> => {
  latestRequest += 1;

  if (isLoading) {
    return;
  }

  isLoading = true;

  let request: number;

  do {
    request = latestRequest;
    await loadLatest();
  } while (request !== latestRequest);

  isLoading = false;
};

const openNode = (key: string): Promise<void> => attempt(OPEN_FAILURE, async () => {
  await plugin.request('node.open', {
    key,
  });
});

const getGroupKeys = (nodes: readonly TreeNodeType[]): string[] =>
  nodes.flatMap(({
    key,
    children,
  }) => (children
    ? [
        key,
        ...getGroupKeys(children),
      ]
    : []));

const changeFilter = (value: string): void => {
  set(filter, value);
  clearTimeout(filterTimer);
  filterTimer = setTimeout(() => void refresh(), FILTER_DELAY_MS);
};

const changeView = (value: string): void => {
  set(view, value === View.Comments ? View.Comments : View.Files);
  void refresh();
};

export const setup = ({
  subscriptions,
  visible,
}: PanelContext): (() => void) => {
  subscriptions.push(
    // ! This event also fires each time a terminal is renamed.
    on('workspace.changed', ({
      context,
    }) => {
      const nextWorkspaceId = context?.workspaceId ?? null;

      if (nextWorkspaceId === workspaceId) {
        return;
      }

      if (workspaceId !== undefined) {
        set(answers, {});
      }

      workspaceId = nextWorkspaceId;
      void refresh();
    }),
    settings.onDidChange(() => void refresh()),
  );

  void refresh();

  const timer = setInterval(() => {
    if (read(visible) && !isLoading) {
      void refresh();
    }
  }, REFRESH_INTERVAL_MS);

  return () => {
    clearInterval(timer);
    clearTimeout(filterTimer);
  };
};

const TodoTree = ({
  shownView,
}: TodoTreePropsType) => {
  const answer = read(answers)[shownView];
  const isFiles = shownView === View.Files;

  if (!answer) {
    return read(failure) ? null : <Spinner label="Looking for todos" />;
  }

  if (answer.status !== WorkspaceStatus.Ready) {
    return <EmptyState {...UNAVAILABLE_TEXT[answer.status]} />;
  }

  if (answer.nodes.length === 0) {
    if (read(filter)) {
      return <EmptyState title="Nothing matches" description="Try another filter." />;
    }

    return isFiles
      ? <EmptyState title="No todo file" description={'Run "Todo: Open" from the search to create one.'} />
      : <EmptyState title="No comment found" description="Comments such as // TODO or # FIXME show up here." />;
  }

  const groupKeys = getGroupKeys(answer.nodes);
  const collapsedKeys = new Set(read(collapsed));
  const expanded = groupKeys.filter((key) => !collapsedKeys.has(key));
  const isAllCollapsed = expanded.length === 0;

  const toggleAll = () => update(collapsed, (keys) => {
    const listedKeys = new Set(groupKeys);
    const otherKeys = keys.filter((key) => !listedKeys.has(key));

    return isAllCollapsed
      ? otherKeys
      : [
          ...otherKeys,
          ...groupKeys,
        ];
  });

  return (
    <Stack gap="xs">
      <Row justify="between">
        <Text muted={true} size="xs">
          {isFiles ? 'Pending: ' : 'Comments: '}
          <Text weight="semibold">{answer.total}</Text>
        </Text>
        <Row gap="none">
          <IconButton
            icon={isAllCollapsed ? 'expand' : 'collapse'}
            label={isAllCollapsed ? 'Expand all' : 'Collapse all'}
            onPress={toggleAll}
            size="sm"
            variant="ghost"
          />
          <IconButton icon="refresh" label="Refresh" onPress={refresh} size="sm" variant="ghost" />
        </Row>
      </Row>
      {answer.isTruncated && (
        <Callout tone="warning" title="Some items are not shown">Use the filter to find them.</Callout>
      )}
      <Tree
        expanded={expanded}
        items={answer.nodes}
        label={isFiles ? 'Todo files' : 'Comments'}
        onSelect={({
          key,
        }) => void openNode(key)}
        onToggle={({
          key,
          expanded: isExpanded,
        }) =>
          update(collapsed, (keys) => (isExpanded
            ? keys.filter((other) => other !== key)
            : [
                ...keys,
                key,
              ]))}
      />
    </Stack>
  );
};

const Panel = () => {
  const failed = read(failure);

  return (
    <Stack gap="sm">
      <Input
        label="Filter"
        labelHidden={true}
        onChange={changeFilter}
        placeholder="Filter"
        type="search"
        value={read(filter)}
      />
      {failed && (
        <Callout title={failed.title} tone="danger">
          <Stack gap="xs">
            <Text>{failed.message}</Text>
            <Button onPress={failed.retry} size="sm" variant="outline">Try again</Button>
          </Stack>
        </Callout>
      )}
      <Tabs label="Todos" onChange={changeView} value={read(view)}>
        <Tab label="Files" value={View.Files}><TodoTree shownView={View.Files} /></Tab>
        <Tab label="Comments" value={View.Comments}><TodoTree shownView={View.Comments} /></Tab>
      </Tabs>
    </Stack>
  );
};

export default Panel;
