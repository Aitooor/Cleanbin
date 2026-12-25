import { Button, Modal } from './CleanUi';

const SHORTCUTS: Array<[string, string]> = [
  ['Ctrl/Cmd + S', 'Save paste (editor)'],
  ['/', 'Search inside paste (viewer)'],
  ['n', 'New paste (viewer)'],
  ['e', 'Edit paste (owner / admin)'],
  ['c', 'Copy paste content (viewer)'],
  ['r', 'Open raw text (viewer)'],
  ['w', 'Toggle word wrap (viewer)'],
  ['t', 'Toggle dark / light theme'],
  ['?', 'Show or hide shortcuts help'],
];

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <Modal title="Keyboard shortcuts" onClose={onClose} footer={<Button onClick={onClose}>Close</Button>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {SHORTCUTS.map(([keys, desc]) => (
          <div key={keys} className="cb-kv-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
            <span style={{ color: 'var(--cb-text-muted)' }}>{desc}</span>
            <kbd style={{ background: 'var(--cb-surface-hover)', border: '1px solid var(--cb-border-strong)', borderRadius: 4, padding: '2px 7px', color: 'var(--cb-text)', fontFamily: 'monospace', fontSize: 11 }}>{keys}</kbd>
          </div>
        ))}
      </div>
    </Modal>
  );
}
