import { useEffect, useState } from 'react';

export function useExpiryCountdown(
  expiresAt: string | null,
  permanent: boolean,
  burnAfterRead: boolean
): string | null {
  const [label, setLabel] = useState<string | null>(null);

  useEffect(() => {
    if (!expiresAt || permanent || burnAfterRead) { setLabel(null); return; }
    const tick = () => {
      const target = new Date(expiresAt).getTime();
      if (!target || Number.isNaN(target)) { setLabel(null); return; }
      const diffMs = target - Date.now();
      if (diffMs <= 0) { setLabel('Deleting soon'); return; }
      const s = Math.floor(diffMs / 1000);
      const d = Math.floor(s / 86400);
      const h = Math.floor((s % 86400) / 3600);
      const m = Math.floor((s % 3600) / 60);
      const parts: string[] = [];
      if (d > 0) parts.push(`${d}d`);
      if (h > 0 || d > 0) parts.push(`${h}h`);
      if (m > 0 || h > 0 || d > 0) parts.push(`${m}m`);
      parts.push(`${s % 60}s`);
      setLabel(`Deleting in: ${parts.join(' ')}`);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [expiresAt, permanent, burnAfterRead]);

  return label;
}
