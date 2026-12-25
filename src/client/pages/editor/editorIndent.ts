import type React from 'react';
import type { RefObject } from 'react';

export function applyTabIndent(
  e: React.KeyboardEvent<HTMLTextAreaElement>,
  content: string,
  setContent: (v: string) => void,
  textareaRef: RefObject<HTMLTextAreaElement | null>
): void {
  if (e.key !== 'Tab') return;
  e.preventDefault();
  const el = e.currentTarget;
  const start = el.selectionStart;
  const end = el.selectionEnd;

  if (start === end && !e.shiftKey) {
    setContent(`${content.slice(0, start)}  ${content.slice(end)}`);
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.selectionStart = start + 2;
        textareaRef.current.selectionEnd = start + 2;
      }
    });
    return;
  }

  const lineStart = content.lastIndexOf('\n', start - 1) + 1;
  const lines = content.slice(lineStart, end).split('\n');
  let deltaFirst = 0;
  let deltaTotal = 0;
  const transformed = lines.map((line, idx) => {
    if (e.shiftKey) {
      if (line.startsWith('  ')) { if (idx === 0) deltaFirst = -2; deltaTotal -= 2; return line.slice(2); }
      if (line.startsWith('\t') || line.startsWith(' ')) { if (idx === 0) deltaFirst = -1; deltaTotal -= 1; return line.slice(1); }
      return line;
    }
    if (idx === 0) deltaFirst = 2;
    deltaTotal += 2;
    return `  ${line}`;
  });
  const next = `${content.slice(0, lineStart)}${transformed.join('\n')}${content.slice(end)}`;
  const newStart = Math.max(lineStart, start + deltaFirst);
  const newEnd = Math.max(newStart, end + deltaTotal);
  setContent(next);
  requestAnimationFrame(() => {
    if (textareaRef.current) {
      textareaRef.current.selectionStart = newStart;
      textareaRef.current.selectionEnd = newEnd;
    }
  });
}
