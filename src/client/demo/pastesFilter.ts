import type { PasteFilterRule } from '../../shared/types';
import { type DemoPaste, demoState } from './state';

export function decoratePaste(item: DemoPaste) {
  const email = demoState.currentUser?.email ?? '';
  const mine = Boolean(email && item.owner === email);
  const sharedWithMe = Boolean(email && item.sharedWith.includes(email));
  return {
    ...item,
    visibility: item.visibility ?? 'public',
    mine,
    sharedWithMe,
    canEdit: Boolean(demoState.currentUser && (demoState.currentUser.role === 'admin' || mine || sharedWithMe)),
    canManageState: Boolean(demoState.currentUser && (demoState.currentUser.role === 'admin' || mine)),
  };
}

function getFieldValue(item: DemoPaste, field?: string): string {
  const tagsText = (item.tags ?? []).join(' ');
  if (field === 'name') return item.name || '';
  if (field === 'content') return item.content || '';
  if (field === 'id') return item.id || '';
  if (field === 'owner') return item.owner || '';
  if (field === 'tags') return tagsText;
  return `${item.name || ''} ${item.content || ''} ${item.id || ''} ${item.owner || ''} ${tagsText}`;
}

function matchesRule(rule: PasteFilterRule, item: DemoPaste): boolean {
  const val = String(rule?.value ?? '').toLowerCase();
  const fieldVal = getFieldValue(item, rule?.field);
  const lower = fieldVal.toLowerCase();
  let matched = false;
  if (rule?.op === 'contains') matched = lower.includes(val);
  else if (rule?.op === 'exact') matched = lower === val;
  else if (rule?.op === 'starts') matched = lower.startsWith(val);
  else if (rule?.op === 'regex') {
    try { matched = new RegExp(String(rule.value ?? ''), 'i').test(fieldVal); } catch { matched = false; }
  }
  return rule?.negate ? !matched : matched;
}

export function filterPastesList(params: {
  scope: string; type?: string; filter?: string; filterField?: string;
  filterRules?: PasteFilterRule[]; matchMode?: string; sort?: string; dir?: string;
}): DemoPaste[] {
  const email = demoState.currentUser?.email ?? '';
  let list = Array.from(demoState.pastes.values()).filter((p) => {
    if (params.scope === 'mine') return Boolean(email && p.owner === email);
    if (params.scope === 'shared') return Boolean(email && p.sharedWith.includes(email));
    if (params.scope === 'anonymous') return p.owner === null;
    if (demoState.currentUser?.role === 'admin') return true;
    return Boolean(email && (p.owner === email || p.sharedWith.includes(email)));
  });
  if (params.type === 'permanent') list = list.filter((p) => p.permanent);
  else if (params.type === 'temporary' || params.type === 'temp') list = list.filter((p) => !p.permanent);
  if (params.filterRules?.length) {
    const isOr = (params.matchMode || 'AND').toUpperCase() === 'OR';
    list = list.filter((p) => (isOr ? params.filterRules!.some((r) => matchesRule(r, p)) : params.filterRules!.every((r) => matchesRule(r, p))));
  } else if (params.filter?.trim()) {
    const q = params.filter.trim().toLowerCase();
    list = list.filter((p) => getFieldValue(p, params.filterField).toLowerCase().includes(q));
  }
  const dir = params.dir === 'asc' ? 'asc' : 'desc';
  list.sort((a, b) => {
    if (!params.sort || params.sort === 'createdAt') {
      const cmp = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return dir === 'asc' ? -cmp : cmp;
    }
    const cmp = params.sort === 'name' ? (a.name || '').localeCompare(b.name || '') : (a.permanent ? 1 : 0) - (b.permanent ? 1 : 0);
    return dir === 'asc' ? cmp : -cmp;
  });
  return list;
}
