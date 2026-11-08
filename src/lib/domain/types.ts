export type ChapterEntry = {
  chapterId: string;
  title: string;
  chapterFile: string;
  outlineFile: string;
  status: 'draft' | 'review' | 'done';
};
export type Manifest = {
  schemaVersion: 1;
  projectId: string;
  title: string;
  language: string;
  chapters: ChapterEntry[];
};
export type ProjectSummary = { id: string; title: string; path: string; updated: string };
export type DocumentInfo = {
  id: string;
  path: string;
  title: string;
  kind: 'chapter' | 'outline' | 'character' | 'lore' | 'plot' | 'agents';
};
export type DocumentData = DocumentInfo & { raw: string; hash: string; diagnostics: string[] };
export type ProjectData = {
  manifest: Manifest;
  manifestHash: string;
  path: string;
  documents: DocumentInfo[];
};
export type Revision = {
  id: string;
  requestId?: string;
  label: string;
  created: string;
  files: { path: string; before: string | null; after: string | null }[];
};
export type Reference = {
  entityId: string;
  sectionId?: string;
  representation?: 'planned' | 'actual';
};
export type ContextItem = {
  documentId: string;
  path: string;
  hash: string;
  text: string;
  reason: string;
};
export type RunState = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled' | 'interrupted';
export type Proposal = {
  stalePaths?: string[];
  id: string;
  projectId: string;
  documentId: string;
  beatId: string;
  baseHash: string;
  baseBody: string;
  instruction: string;
  provider: 'openai' | 'grok';
  model: string;
  context: ContextItem[];
  text: string;
  status: RunState;
  accepted: boolean;
  created: string;
  error?: string;
  kind: 'draft' | 'review';
};
export type ProviderStatus = {
  id: 'openai' | 'grok';
  ready: boolean;
  label: string;
  message: string;
  models: { id: string; name: string }[];
  activeAccount?: string;
  accounts?: { id: string; label: string; signedIn: boolean }[];
};
