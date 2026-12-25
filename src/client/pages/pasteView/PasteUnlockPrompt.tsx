export function PasteUnlockPrompt({
  mode, value, error, onChange, onSubmit,
}: {
  mode: 'link' | 'password';
  value: string;
  error: string | null;
  onChange: (v: string) => void;
  onSubmit: () => void;
}) {
  return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, fontFamily: 'Fira Mono, Menlo, Monaco, Consolas, monospace' }}>
      <div style={{ width: '100%', maxWidth: 380, padding: 20, background: '#1e1e1e', border: '1px solid #333', borderRadius: 4 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#e0e0e0', marginBottom: 6 }}>
          {mode === 'password' ? 'password-protected paste' : 'encrypted paste'}
        </div>
        <p style={{ margin: '0 0 12px', fontSize: 12, color: '#888', lineHeight: 1.5 }}>
          {mode === 'password'
            ? 'Enter the passphrase to decrypt this paste locally in your browser.'
            : 'This paste is end-to-end encrypted. Enter the decryption key from the URL fragment.'}
        </p>
        <input
          type="password"
          placeholder={mode === 'password' ? 'enter passphrase' : 'paste decryption key'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && value.trim()) onSubmit(); }}
          style={{ marginBottom: 10, fontFamily: 'inherit', fontSize: 12 }}
        />
        {error && <p style={{ margin: '0 0 10px', fontSize: 11, color: '#e07a7a' }}>{error}</p>}
        <button
          type="button"
          onClick={() => { if (value.trim()) onSubmit(); }}
          className="login-secondary-button"
          style={{ width: '100%', background: '#282828', color: '#e0e0e0', border: '1px solid #444', borderRadius: 4, padding: '8px 12px', fontFamily: 'inherit', fontSize: 12, fontWeight: 600 }}
        >
          decrypt in browser
        </button>
      </div>
    </div>
  );
}
