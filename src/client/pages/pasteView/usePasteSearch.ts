import { useEffect, useMemo, useState } from 'react';

export function usePasteSearch(content: string) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const matchingLines = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !content) return [] as number[];
    const out: number[] = [];
    const lines = content.replace(/\r\n?/g, '\n').split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      if (lines[i].toLowerCase().includes(q)) out.push(i + 1);
    }
    return out;
  }, [content, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open || matchingLines.length === 0) return;
    const lineNo = matchingLines[activeIndex % matchingLines.length];
    document.getElementById(`cb-line-${lineNo}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [open, matchingLines, activeIndex]);

  const next = () => setActiveIndex((i) => (matchingLines.length ? (i + 1) % matchingLines.length : 0));
  const prev = () => setActiveIndex((i) => (matchingLines.length ? (i - 1 + matchingLines.length) % matchingLines.length : 0));
  const activeLine = open && matchingLines.length > 0 ? matchingLines[activeIndex % matchingLines.length] : null;

  return { open, setOpen, query, setQuery, matchingLines, activeIndex, activeLine, next, prev };
}
