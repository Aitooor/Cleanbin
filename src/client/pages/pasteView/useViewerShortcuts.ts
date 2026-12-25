import { useEffect } from 'react';

interface ViewerShortcutHandlers {
  onNew: () => void;
  onEdit?: () => void;
  onCopy: () => void;
  onRaw: () => void;
  onToggleWrap: () => void;
  onOpenSearch: () => void;
  onToggleTheme: () => void;
  onToggleShortcuts: () => void;
}

export function useViewerShortcuts(h: ViewerShortcutHandlers, enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'n') { e.preventDefault(); h.onNew(); }
      else if (e.key === 'e' && h.onEdit) { e.preventDefault(); h.onEdit(); }
      else if (e.key === 'c') { e.preventDefault(); h.onCopy(); }
      else if (e.key === 'r') { e.preventDefault(); h.onRaw(); }
      else if (e.key === 'w') { e.preventDefault(); h.onToggleWrap(); }
      else if (e.key === '/') { e.preventDefault(); h.onOpenSearch(); }
      else if (e.key === 't') { e.preventDefault(); h.onToggleTheme(); }
      else if (e.key === '?') { e.preventDefault(); h.onToggleShortcuts(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, h]);
}
