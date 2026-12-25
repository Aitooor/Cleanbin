const EXT_BY_LANG: Record<string, string> = {
  typescript: 'ts',
  javascript: 'js',
  python: 'py',
  markdown: 'md',
  json: 'json',
  yaml: 'yml',
  html: 'html',
  xml: 'xml',
  css: 'css',
  sql: 'sql',
  bash: 'sh',
  shell: 'sh',
  rust: 'rs',
  go: 'go',
  java: 'java',
  c: 'c',
  cpp: 'cpp',
};

export function resolveDownloadFilename(name: string, id: string, lang: string): string {
  const cleaned = name
    .trim()
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_')
    .slice(0, 80);
  if (cleaned) {
    return /\.[a-z0-9]{1,8}$/i.test(cleaned) ? cleaned : `${cleaned}.${EXT_BY_LANG[lang] || 'txt'}`;
  }
  return `paste-${id}.${EXT_BY_LANG[lang] || 'txt'}`;
}

export function downloadPasteFile(content: string, name: string, id: string, lang: string): void {
  const filename = resolveDownloadFilename(name, id, lang);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
