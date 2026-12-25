import { FiCode, FiEye } from 'react-icons/fi';

interface EditorStatusFooterProps {
  content: string;
  showTags: boolean;
  tagsInput: string;
  markdownPreview: boolean;
  onTagsChange: (v: string) => void;
  onTogglePreview: () => void;
}

export function EditorStatusFooter({
  content,
  showTags,
  tagsInput,
  markdownPreview,
  onTagsChange,
  onTogglePreview,
}: EditorStatusFooterProps) {
  if (!content && !showTags) return null;
  const lineCount = content ? content.split(/\r\n|\r|\n/).length : 0;
  const bytes = new TextEncoder().encode(content).length;
  const sizeLabel = bytes >= 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${bytes} B`;

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '4px 10px', borderTop: '1px solid var(--cb-border-soft)', backgroundColor: 'var(--cb-bg)', fontSize: 11, fontFamily: 'Fira Mono, Menlo, Monaco, Consolas, monospace', color: 'var(--cb-text-faint)', flexShrink: 0, flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
        {showTags && (
          <input
            type="text"
            aria-label="Paste tags"
            placeholder="tags (comma-separated, max 5)"
            value={tagsInput}
            onChange={(e) => onTagsChange(e.target.value)}
            style={{ width: '100%', maxWidth: 260, height: 26, marginBottom: 0, padding: '0 7px', fontSize: 11, fontFamily: 'inherit', backgroundColor: 'var(--cb-bg-alt)', color: 'var(--cb-text-muted)', border: '1px solid var(--cb-border)', borderRadius: 4 }}
          />
        )}
      </div>
      {content && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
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
      )}
    </div>
  );
}
