'use client';
import { useState } from 'react';
import { Modal } from '@/components/Modal';
import { errorCls, inputCls, primaryBtn, quietBtn } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useApi, useWorkspace } from '@/lib/workspace';

/** Renames the chamber on screen. */
export function RenameChamber({ onClose }: { onClose(): void }) {
  const api = useApi();
  const { refreshMe } = useAuth();
  const { current } = useWorkspace();
  const [name, setName] = useState(current.label);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      await api('/chambers/current', { method: 'PATCH', body: { name: name.trim() } });
      // The new name reaches the screen through the profile.
      await refreshMe();
      onClose();
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return (
    <Modal title="Rename chamber" subtitle="Everyone in the chamber sees the new name." onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <label className="block text-sm">Chamber name
          <input required autoFocus maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </label>
        {error && <p role="alert" className={errorCls}>{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={quietBtn}>Cancel</button>
          <button disabled={busy || !name.trim()} className={primaryBtn}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}
