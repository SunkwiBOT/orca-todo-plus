import type { IconName } from 'orca';

export type TreeNodeType = {
  key: string;
  label: string;
  description?: string;
  icon?: IconName;
  children?: TreeNodeType[];
};

export enum WorkspaceStatus {
  Ready = 'ready',
  None = 'none',
  Remote = 'remote',
}

export type TreeAnswerType = {
  status: WorkspaceStatus;
  nodes: TreeNodeType[];
  total: number;
  isTruncated: boolean;
};

export type RevealType = {
  line: number;
  text: string;
};

// ! Orca types requests by declaration merging, which only works with an interface.
declare module 'orca' {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface PluginRequests {
    'files.list': {
      input: {
        filter: string;
      };
      output: TreeAnswerType;
    };
    'comments.list': {
      input: {
        filter: string;
      };
      output: TreeAnswerType;
    };
    'node.open': {
      input: {
        key: string;
      };
    };
    'file.open': {
      input: {
        path: string;
        line: number;
      };
    };
    'reveal.take': {
      output: RevealType | null;
    };
  }

  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface PluginPanelEvents {
    'reveal.requested': RevealType;
  }
}
