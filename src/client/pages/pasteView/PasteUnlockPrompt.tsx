export function PasteUnlockPrompt({
  mode, value, error, onChange, onSubmit,
}: {
  mode: 'link' | 'password' | 'burn';
  value: string;
  error: string | null;
  onChange: (v: string) => void;
  onSubmit: () => void;
}) {
  const isBurn = mode === 'burn';
  return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, fontFamily: 'Fira Mono, Menlo, Monaco, Consolas, monospace' }}>
      <div style={{ width: '100%', maxWidth: 380, padding: 20, background: 'var(--cb-bg)', border: '1px solid var(--cb-border)', borderRadius: 4 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--cb-text)', marginBottom: 6 }}>
          {isBurn ? 'one-time paste' : mode === 'password' ? 'password-protected paste' : 'encrypted paste'}
        </div>
        <p style={{ margin: '0 0 12px', fontSize: 12, color: 'var(--cb-text-dim)', lineHeight: 1.5 }}>
          {isBurn
            ? 'Opening this paste permanently deletes it from the server.'
            : mode === 'password'
              ? 'Enter the passphrase to decrypt this paste locally in your browser.'
              : 'This paste is end-to-end encrypted. Enter the decryption key from the URL fragment.'}
        </p>
        {!isBurn && (
          <input
            type="password"
            placeholder={mode === 'password' ? 'enter passphrase' : 'paste decryption key'}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && value.trim()) onSubmit(); }}
            style={{ marginBottom: 10, fontFamily: 'inherit', fontSize: 12 }}
          />
        )}
        {error && <p style={{ margin: '0 0 10px', fontSize: 11, color: 'var(--cb-danger)' }}>{error}</p>}
        <button
          type="button"
          onClick={() => { if (isBurn || value.trim()) onSubmit(); }}
          className="login-secondary-button"
          style={{ width: '100%', background: 'var(--cb-surface-hover)', color: 'var(--cb-text)', border: '1px solid var(--cb-border-strong)', borderRadius: 4, padding: '8px 12px', fontFamily: 'inherit', fontSize: 12, fontWeight: 600 }}
        >
          {isBurn ? 'reveal one-time paste' : 'decrypt in browser'}
        </button>
      </div>
    </div>
  );
}
