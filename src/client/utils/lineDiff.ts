export type DiffLineType = 'same' | 'add' | 'del';

export interface DiffLine {
  type: DiffLineType;
  oldLine?: number;
  newLine?: number;
  text: string;
}

export interface DiffStats {
  added: number;
  removed: number;
}

export function computeLineDiff(oldText: string, newText: string): { lines: DiffLine[]; stats: DiffStats } {
  const a = oldText.length === 0 ? [] : oldText.replace(/\r\n?/g, '\n').split('\n');
  const b = newText.length === 0 ? [] : newText.replace(/\r\n?/g, '\n').split('\n');
  const m = a.length;
  const n = b.length;

  // Fallback for very large inputs to avoid quadratic memory blowup.
  if (m * n > 2_000_000) {
    const lines: DiffLine[] = [];
    const max = Math.max(m, n);
    let added = 0;
    let removed = 0;
    for (let i = 0; i < max; i += 1) {
      if (i < m && i < n && a[i] === b[i]) {
        lines.push({ type: 'same', oldLine: i + 1, newLine: i + 1, text: a[i] });
      } else {
        if (i < m) { lines.push({ type: 'del', oldLine: i + 1, text: a[i] }); removed += 1; }
        if (i < n) { lines.push({ type: 'add', newLine: i + 1, text: b[i] }); added += 1; }
      }
    }
    return { lines, stats: { added, removed } };
  }

  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let added = 0;
  let removed = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({ type: 'same', oldLine: i + 1, newLine: j + 1, text: a[i] });
      i += 1; j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: 'del', oldLine: i + 1, text: a[i] });
      removed += 1; i += 1;
    } else {
      lines.push({ type: 'add', newLine: j + 1, text: b[j] });
      added += 1; j += 1;
    }
  }
  while (i < m) { lines.push({ type: 'del', oldLine: i + 1, text: a[i] }); removed += 1; i += 1; }
  while (j < n) { lines.push({ type: 'add', newLine: j + 1, text: b[j] }); added += 1; j += 1; }

  return { lines, stats: { added, removed } };
}
