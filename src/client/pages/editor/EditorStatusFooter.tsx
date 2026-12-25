import { FiCode, FiEye } from '../../components/Icons';

interface EditorStatusFooterProps {
  content: string;
  markdownPreview: boolean;
  onTogglePreview: () => void;
}

export function EditorStatusFooter({
  content,
  markdownPreview,
  onTogglePreview,
}: EditorStatusFooterProps) {
  if (!content) return null;
  const lineCount = content.split(/\r\n|\r|\n/).length;
  const bytes = new TextEncoder().encode(content).length;
  const sizeLabel = bytes >= 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${bytes} B`;

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10, padding: '4px 10px', borderTop: '1px solid var(--cb-border-soft)', backgroundColor: 'var(--cb-bg)', fontSize: 11, fontFamily: 'Fira Mono, Menlo, Monaco, Consolas, monospace', color: 'var(--cb-text-faint)', flexShrink: 0 }}>
      <span>{lineCount} {lineCount === 1 ? 'line' : 'lines'} · {sizeLabel}</span>
      <button
        type="button"
        onClick={onTogglePreview}
        aria-label="Toggle markdown preview"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 7px', height: 24, fontSize: 11, fontFamily: 'inherit', backgroundColor: markdownPreview ? 'var(--cb-surface-hover)' : 'transparent', color: markdownPreview ? 'var(--cb-text)' : 'var(--cb-text-dim)', border: '1px solid var(--cb-border)', borderRadius: 4, cursor: 'pointer' }}
      >
        {markdownPreview ? <FiCode size={12} /> : <FiEye size={12} />}
        <span>{markdownPreview ? 'Edit' : 'Preview'}</span>
      </button>
    </div>
  );
}
