import { FiClipboard } from '../../../components/Icons';
import type { ApiTokenInfo } from '../../../../shared/types';
import { Button, type ConfirmRequest, IconButton } from '../../../components/CleanUi';
import { formatDate, formatDateTime } from '../../../utils/format';

export function AccountTokensPanel({
  originUrl, tokens, tokenLabel, freshToken, busy,
  onLabelChange, onCreate, onRevoke, onCopy, onConfirm,
}: {
  originUrl: string; tokens: ApiTokenInfo[] | null; tokenLabel: string; freshToken: string | null; busy: boolean;
  onLabelChange: (v: string) => void; onCreate: () => void; onRevoke: (t: ApiTokenInfo) => void;
  onCopy: (text: string, msg: string) => void; onConfirm: (req: ConfirmRequest) => void;
}) {
  const curl = freshToken
    ? `cat file.txt | curl -fsS -H "Authorization: Bearer ${freshToken}" -H "X-TTL: permanent" -H "X-Name: My Snippet" --data-binary @- ${originUrl}/raw`
    : `cat file.txt | curl -fsS --data-binary @- ${originUrl}/raw`;
  return (
    <div className="cb-panel">
      <div className="cb-section-head">
        <div>
          <span className="cb-section-title">personal api tokens & cli</span>
          <div className="cb-section-sub">Pipe logs or files straight from your terminal via POST /raw (only SHA-256 hashes are stored).</div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label className="cb-field" style={{ flex: '1 1 220px' }}>
          <span className="cb-label">token label</span>
          <input type="text" className="cb-input" placeholder="e.g. laptop-cli" maxLength={80} value={tokenLabel} onChange={(e) => onLabelChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') onCreate(); }} />
        </label>
        <Button variant="primary" disabled={busy} onClick={onCreate}>create token</Button>
      </div>
      {freshToken && (
        <div className="cb-notice cb-notice--warn" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div>Copy your new API token now — it will never be displayed again:</div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input className="cb-input" readOnly value={freshToken} onFocus={(e) => e.target.select()} />
            <IconButton label="Copy API token" onClick={() => onCopy(freshToken, 'API token copied')}><FiClipboard size={15} /></IconButton>
          </div>
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input className="cb-input" readOnly value={curl} onFocus={(e) => e.target.select()} style={{ fontSize: 11, color: '#9e9e9e' }} />
        <IconButton label="Copy curl command" onClick={() => onCopy(curl, 'CLI command copied')}><FiClipboard size={15} /></IconButton>
      </div>
      {tokens === null ? <div className="cb-section-sub">Loading tokens…</div> : tokens.length === 0 ? <div className="cb-section-sub">No personal API tokens created yet.</div> : tokens.map((tok) => (
        <div className="cb-kv-row" key={tok.id}>
          <div>
            <div>{tok.name} <span style={{ color: '#888', fontSize: 11 }}>({tok.tokenPrefix}…)</span></div>
            <div className="cb-section-sub">created {formatDate(tok.createdAt)} · {tok.lastUsedAt ? `last used ${formatDateTime(tok.lastUsedAt)}` : 'never used'}</div>
          </div>
          <Button size="sm" variant="danger" disabled={busy} onClick={() => onConfirm({ title: 'revoke api token', description: `Revoke token "${tok.name}" (${tok.tokenPrefix}…)?`, confirmLabel: 'Revoke', danger: true, onConfirm: () => onRevoke(tok) })}>revoke</Button>
        </div>
      ))}
    </div>
  );
}
