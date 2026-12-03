'use client';
import { useState, type ReactNode } from 'react';
import { Modal } from '@/components/Modal';
import { dangerBtn, errorCls, quietBtn } from '@/components/ui';

/**
 * Asks before something is deleted. Focus starts on Cancel, so pressing Enter by habit deletes nothing.
 * `onConfirm` closes the dialog when it succeeds; what it throws is shown here.
 */
export function ConfirmDialog({ title, confirmLabel, onConfirm, onClose, children }: {
  title: string; confirmLabel: string; onConfirm(): Promise<void>; onClose(): void; children: ReactNode;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setError(''); setBusy(true);
    try { await onConfirm(); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  }
  // Once the request is on its way, closing would hide what happened to it.
  const close = () => { if (!busy) onClose(); };

  return (
    <Modal title={title} onClose={close}>
      <p className="break-words text-sm text-fg-soft">{children}</p>
      {error && <p role="alert" className={errorCls}>{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" autoFocus onClick={close} disabled={busy} className={quietBtn}>Cancel</button>
        <button type="button" onClick={confirm} disabled={busy} className={dangerBtn}>{busy ? 'Working…' : confirmLabel}</button>
      </div>
    </Modal>
  );
}
