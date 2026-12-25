import type { PasteFilterRule, PasteRecord } from '../../shared/types.js';
import { compileSafeRegex } from '../../shared/validation.js';
import { type PasteViewer, toAccessFields } from '../services/pasteAccess.js';

export const withPasteAccess = (item: PasteRecord, viewer: PasteViewer) => ({
  ...item,
  ...toAccessFields(item, viewer),
});

export function filterPastesByType(items: PasteRecord[], type?: string): PasteRecord[] {
  if (type === 'permanent') return items.filter((item) => item.permanent);
  if (type === 'temporary' || type === 'temp') return items.filter((item) => !item.permanent);
  return items;
}

export function sortPastesForListing(items: PasteRecord[], sort?: string, dir?: string): PasteRecord[] {
  if (!sort || sort === 'createdAt') {
    const sorted = [...items].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return dir === 'asc' ? sorted.reverse() : sorted;
  }
  const sorted = [...items].sort((a, b) => {
    if (sort === 'name') return String(a.name || '').localeCompare(String(b.name || ''));
    if (sort === 'permanent') return (a.permanent ? 1 : 0) - (b.permanent ? 1 : 0);
    return 0;
  });
  return dir === 'asc' ? sorted : sorted.reverse();
}

function getFieldValue(item: PasteRecord, field?: string): string {
  const tagsText = (item.tags ?? []).join(' ');
  if (field === 'name') return item.name || '';
  if (field === 'content') return item.content || '';
  if (field === 'id') return item.id || '';
  if (field === 'owner') return item.owner || '';
  if (field === 'tags') return tagsText;
  return `${item.name || ''} ${item.content || ''} ${item.id || ''} ${item.owner || ''} ${tagsText}`;
}

function matchesRule(rule: PasteFilterRule, item: PasteRecord): boolean {
  const value = String(rule?.value ?? '').toLowerCase();
  const fieldValue = getFieldValue(item, rule?.field);
  const lower = fieldValue.toLowerCase();
  let matched = false;
  if (rule?.op === 'contains') matched = lower.includes(value);
  else if (rule?.op === 'exact') matched = lower === value;
  else if (rule?.op === 'starts') matched = lower.startsWith(value);
  else if (rule?.op === 'regex') {
    const rx = compileSafeRegex(String(rule.value ?? ''));
    matched = rx ? rx.test(fieldValue) : false;
  }
  return rule?.negate ? !matched : matched;
}

export function matchesFilterRules(rules: PasteFilterRule[], item: PasteRecord, matchMode: string): boolean {
  const results = rules.map((rule) => matchesRule(rule, item));
  return matchMode.toUpperCase() === 'OR' ? results.some(Boolean) : results.every(Boolean);
}

export function matchesSimpleFilter(item: PasteRecord, query: string, field?: string): boolean {
  const q = query.toLowerCase();
  return getFieldValue(item, field).toLowerCase().includes(q);
}
