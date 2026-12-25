import { marked } from 'marked';
import {
  ALLOWED_TAGS,
  DROP_SUBTREE_TAGS,
  escapeAttr,
  isSafeHref,
  parseAttributes,
  VOID_TAGS,
} from './markdownPolicy';

function buildSafeAttrs(tag: string, attrs: Map<string, string>): string {
  if (tag === 'a') {
    const href = attrs.get('href') ?? '';
    let out = '';
    if (isSafeHref(href)) {
      const trimmed = href.trim();
      const target = /^https?:\/\//i.test(trimmed) ? ' target="_blank"' : '';
      out += ` href="${escapeAttr(trimmed)}" rel="noopener noreferrer"${target}`;
    }
    const title = attrs.get('title');
    return title ? `${out} title="${escapeAttr(title)}"` : out;
  }
  if (tag === 'th' || tag === 'td') {
    const align = (attrs.get('align') || '').toLowerCase();
    return align === 'left' || align === 'center' || align === 'right' ? ` align="${align}"` : '';
  }
  if (tag === 'code') {
    const langMatch = (attrs.get('class') || '').match(/\blanguage-[a-z0-9_-]+\b/i);
    return langMatch ? ` class="${escapeAttr(langMatch[0])}"` : '';
  }
  return '';
}

export function sanitizeMarkdownHtml(dirtyHtml: string): string {
  let cleaned = dirtyHtml.replace(/<!--[\s\S]*?-->/g, '');
  for (const blocked of DROP_SUBTREE_TAGS) {
    cleaned = cleaned
      .replace(new RegExp(`<${blocked}\\b[^>]*>[\\s\\S]*?<\\/${blocked}\\s*>`, 'gi'), '')
      .replace(new RegExp(`<\\/?${blocked}\\b[^>]*>`, 'gi'), '');
  }
  const tagRegex = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)(\s[^<>]*?)?\s*\/?>/g;
  const openStack: string[] = [];
  let lastIdx = 0;
  let out = '';
  const escapeText = (s: string) => s.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(cleaned)) !== null) {
    out += escapeText(cleaned.slice(lastIdx, match.index));
    lastIdx = tagRegex.lastIndex;
    const tag = match[1].toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) continue;
    if (match[0].startsWith('</')) {
      if (VOID_TAGS.has(tag)) continue;
      const pos = openStack.lastIndexOf(tag);
      while (pos !== -1 && openStack.length > pos) out += `</${openStack.pop()!}>`;
      continue;
    }
    const attrs = parseAttributes(match[2] ?? '');
    if (tag === 'input') {
      if ((attrs.get('type') || '').toLowerCase() === 'checkbox') {
        out += `<input type="checkbox" disabled=""${attrs.has('checked') ? ' checked=""' : ''} />`;
      }
      continue;
    }
    const safeAttrs = buildSafeAttrs(tag, attrs);
    if (VOID_TAGS.has(tag)) out += `<${tag}${safeAttrs} />`;
    else { openStack.push(tag); out += `<${tag}${safeAttrs}>`; }
  }
  out += escapeText(cleaned.slice(lastIdx));
  while (openStack.length > 0) out += `</${openStack.pop()!}>`;
  return out;
}

export function renderSafeMarkdown(markdownSource: string): string {
  return sanitizeMarkdownHtml(marked.parse(markdownSource, { async: false, gfm: true, breaks: true }) as string);
}
