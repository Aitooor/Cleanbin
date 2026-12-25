import { useMemo } from 'react';
import { buildShareQrSvg } from '../utils/qrShare';
import { Button, Modal } from './CleanUi';

interface ShareQrModalProps {
  open: boolean;
  url: string;
  onClose: () => void;
  onCopyUrl: () => void;
}

export function ShareQrModal({ open, url, onClose, onCopyUrl }: ShareQrModalProps) {
  const qrSvg = useMemo(() => (open && url ? buildShareQrSvg(url) : ''), [open, url]);
  if (!open) return null;

  return (
    <Modal title="Share via QR code" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
        <div
          style={{
            background: '#ffffff',
            padding: 10,
            borderRadius: 6,
            width: 196,
            height: 196,
            lineHeight: 0,
          }}
          dangerouslySetInnerHTML={{ __html: qrSvg }}
        />
        <div
          style={{
            width: '100%',
            fontSize: 12,
            color: 'var(--cb-text-muted)',
            wordBreak: 'break-all',
            textAlign: 'center',
            fontFamily: 'Fira Mono, Menlo, Monaco, Consolas, monospace',
          }}
        >
          {url}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button variant="primary" onClick={onCopyUrl}>
            Copy link
          </Button>
          <Button onClick={onClose}>Close</Button>
        </div>
      </div>
    </Modal>
  );
}
