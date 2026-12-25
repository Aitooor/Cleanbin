import type { PasteSortDir, PasteSortField, PasteTtlOption, PasteVisibility } from '../../../../shared/types';

export type SortValue = 'default' | 'createdAt:asc' | 'name:asc' | 'name:desc';

export const SORT_OPTIONS: Array<{ value: SortValue; label: string }> = [
  { value: 'default', label: 'newest first' },
  { value: 'createdAt:asc', label: 'oldest first' },
  { value: 'name:asc', label: 'name a→z' },
  { value: 'name:desc', label: 'name z→a' },
];

export type EditState = {
  id: string;
  name: string;
  content: string;
  tags: string;
  visibility: PasteVisibility;
  initialVisibility: PasteVisibility;
  ttlChoice: '' | PasteTtlOption;
  currentPermanent: boolean;
  currentBurn: boolean;
  owner: string;
  initialOwner: string;
  canManageState: boolean;
  version: number;
  updatedAt?: string;
  saving: boolean;
  conflict: boolean;
  error: string | null;
  conflictName?: string;
  conflictContent?: string;
  conflictVersion?: number;
};

export type ShareState = { id: string; list: string[]; email: string; busy: boolean };

export function decodeSort(value: SortValue): { sort: PasteSortField | null; dir: PasteSortDir } {
  if (value === 'default') return { sort: null, dir: 'desc' };
  const [field, dir] = value.split(':');
  return { sort: field as PasteSortField, dir: dir as PasteSortDir };
}
