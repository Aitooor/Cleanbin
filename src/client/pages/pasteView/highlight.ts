import hljs from 'highlight.js/lib/core';
import 'highlight.js/styles/github-dark.css';
import bash from 'highlight.js/lib/languages/bash';
import cLang from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import csharp from 'highlight.js/lib/languages/csharp';
import css from 'highlight.js/lib/languages/css';
import diff from 'highlight.js/lib/languages/diff';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import go from 'highlight.js/lib/languages/go';
import ini from 'highlight.js/lib/languages/ini';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import kotlin from 'highlight.js/lib/languages/kotlin';
import markdown from 'highlight.js/lib/languages/markdown';
import python from 'highlight.js/lib/languages/python';
import rust from 'highlight.js/lib/languages/rust';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';

const LANGUAGES: Array<[string, Parameters<typeof hljs.registerLanguage>[1]]> = [
  ['javascript', javascript], ['typescript', typescript], ['python', python], ['bash', bash],
  ['json', json], ['java', java], ['kotlin', kotlin], ['sql', sql], ['yaml', yaml],
  ['dockerfile', dockerfile], ['rust', rust], ['go', go], ['xml', xml], ['css', css],
  ['c', cLang], ['cpp', cpp], ['csharp', csharp], ['markdown', markdown], ['diff', diff], ['ini', ini],
];

for (const [name, def] of LANGUAGES) hljs.registerLanguage(name, def);
export const LANGUAGE_NAMES = LANGUAGES.map(([n]) => n);

function splitHighlightedHtmlByLine(html: string): string[] {
  const openTags: string[] = [];
  const tagRegex = /<\/?span[^>]*>/g;
  return html.split('\n').map((raw) => {
    const prefix = openTags.join('');
    let match: RegExpExecArray | null;
    tagRegex.lastIndex = 0;
    while ((match = tagRegex.exec(raw)) !== null) {
      if (match[0].startsWith('</')) openTags.pop();
      else if (!match[0].endsWith('/>')) openTags.push(match[0]);
    }
    return `${prefix}${raw}${'</span>'.repeat(openTags.length)}`;
  });
}

export interface HighlightResult {
  detectedLang: string;
  linesHtml: string[];
  importStart: number;
  importEnd: number;
  importCount: number;
}

export function highlightPaste(content: string, langOverride: string): HighlightResult {
  if (!content) return { detectedLang: 'plaintext', linesHtml: [], importStart: -1, importEnd: -1, importCount: 0 };
  const normalized = content.replace(/\r\n?/g, '\n');
  const rawLines = normalized.split('\n');
  let detectedLang = 'plaintext';
  let fullHtml = '';
  if (langOverride === 'plaintext') {
    fullHtml = normalized.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  } else if (langOverride !== 'auto' && hljs.getLanguage(langOverride)) {
    detectedLang = langOverride;
    fullHtml = hljs.highlight(normalized, { language: langOverride, ignoreIllegals: true }).value;
  } else {
    const res = hljs.highlightAuto(normalized);
    detectedLang = res.language || 'plaintext';
    fullHtml = res.value;
  }
  let importStart = -1;
  let importEnd = -1;
  let importCount = 0;
  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    if (/^\s*import(\s+type|\s+static|\s+)/.test(line)) {
      if (importStart === -1) importStart = i;
      importEnd = i;
      importCount += 1;
    } else if (importStart !== -1 && /^(\s*$|\s*\/\/.*$)/.test(line)) importEnd = i;
    else if (importStart !== -1) break;
  }
  if (importCount < 2) { importStart = -1; importEnd = -1; }
  return { detectedLang, linesHtml: splitHighlightedHtmlByLine(fullHtml), importStart, importEnd, importCount };
}

export function formatPasteNameHtml(name: string): string {
  if (!name) return '';
  const HR = '\u0001HR\u0001';
  return name.replace(/<br\s*\/?>/gi, '\n').replace(/<hr\s*\/?>/gi, HR)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    .replace(/\n/g, '<br />').split(HR)
    .join('<hr style="margin:6px 0;border:none;border-top:1px solid rgba(255,255,255,0.25);" />');
}
