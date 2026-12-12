export type TreeNodeKind = 'folder' | 'document';

export interface DossierTreeNode {
  id: string;
  label: string;
  kind: TreeNodeKind;
  expanded?: boolean;
  children?: DossierTreeNode[];
}

export interface ClassifiedTableItem {
  id: string;
  rubriqueId: string;
  etapeMission: string;
  norme: string;
  methode: string;
  reference: string;
  displayTitle: string;
  rowCount: number;
  element: HTMLTableElement;
}

export interface AuditMessageTable {
  caption: string;
  headers: string[];
  rows: string[][];
}

export type ChatContextItemKind = 'document' | 'collection' | 'dossier';

export interface ChatIntegratedItem {
  id: string;
  nodeId: string;
  label: string;
  kind: ChatContextItemKind;
  docCount: number;
  sourceDocFormat?: 'docx' | 'xlsx' | 'pdf';
  phase?: string;
  driveId?: string;
  sizeLabel?: string;
}

export interface AuditChatMessage {
  id: string;
  role: 'user' | 'assistant';
  author: string;
  timestamp: string;
  content: string;
  table?: AuditMessageTable;
  attachments?: ChatIntegratedItem[];
}

export type ActiveWorkspaceTab =
  | 'workspace'
  | 'suivi-recos-analytics'
  | 'recos'
  | 'audit-plan'
  | 'schema'
  | 'script';

export type AccordionMode = 'multi' | 'single';
