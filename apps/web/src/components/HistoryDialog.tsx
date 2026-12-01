'use client';
import { useEffect, useState } from 'react';
import { AuditList } from '@/components/AuditList';
import { Modal, quietBtn } from '@/components/Modal';
import type { AuditList as History } from '@/lib/api';
import { useApi } from '@/lib/workspace';

export function HistoryDialog({ path, subtitle, onClose }: { path: string; subtitle: string; onClose(): void }) {
  const api = useApi();
  const [history, setHistory] = useState<History | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    api<History>(path).then((h) => live && setHistory(h)).catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [api, path]);

  return (
    <Modal title="Change history" subtitle={subtitle} onClose={onClose}>
      {error ? <p role="alert" className="text-sm text-red-600">{error}</p>
        : history === null ? <p className="text-sm text-stone-500">Loading…</p>
        : history.items.length === 0 ? <p className="text-sm text-stone-500">No changes recorded.</p>
        : <AuditList {...history} />}
      <div className="flex justify-end"><button type="button" onClick={onClose} className={quietBtn}>Close</button></div>
    </Modal>
  );
}
