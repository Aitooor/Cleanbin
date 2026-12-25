export type PasteTtlOption = '1h' | '24h' | '7d' | '30d' | 'burn' | 'permanent';
export type PasteVisibility = 'public' | 'private';

export type PasteScope = 'all' | 'mine' | 'shared' | 'anonymous' | 'default';
export type PasteFilterField = 'any' | 'name' | 'content' | 'id' | 'owner' | 'tags';
export type PasteFilterOp = 'contains' | 'exact' | 'starts' | 'regex';
export type PasteMatchMode = 'AND' | 'OR';
export type PasteSortField = 'createdAt' | 'name' | 'permanent';
export type PasteSortDir = 'asc' | 'desc';

export interface PasteFilterRule {
  field: PasteFilterField;
  op: PasteFilterOp;
  value: string;
  negate: boolean;
}

export interface PasteListQuery {
  scope: PasteScope;
  query: string;
  filterRules: PasteFilterRule[];
  matchMode: PasteMatchMode;
  sort: PasteSortField | null;
  dir: PasteSortDir;
}

export interface PasteRecord {
  id: string;
  content: string;
  name: string;
  permanent: boolean;
  visibility?: PasteVisibility;
  tags?: string[];
  burnAfterRead?: boolean;
  burned?: boolean;
  slidingTtl?: boolean;
  createdAt: string;
  updatedAt: string;
  expiresAt?: string | null;
  owner: string | null;
  sharedWith: string[];
  version: number;
}

export interface ListedPaste {
  id: string;
  name: string;
  content?: string;
  permanent: boolean;
  visibility?: PasteVisibility;
  tags?: string[];
  burnAfterRead?: boolean;
  createdAt: string;
  updatedAt?: string;
  expiresAt?: string | null;
  owner?: string | null;
  sharedWith?: string[];
  mine?: boolean;
  canEdit?: boolean;
  canManageState?: boolean;
  version?: number;
}

export interface PagedResponse<T> {
  total: number;
  page: number;
  limit: number;
  items: T[];
  truncated?: boolean;
}

export interface PasteRevisionSummary {
  version: number;
  name: string;
  createdAt: string;
}

export interface PasteRevisionDetail extends PasteRevisionSummary {
  content: string;
}
