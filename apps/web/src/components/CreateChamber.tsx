'use client';
import { useState } from 'react';
import { inputCls, primaryBtn } from '@/components/Modal';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useWorkspace } from '@/lib/workspace';

export function CreateChamber() {
  const { refreshMe } = useAuth();
  const { select } = useWorkspace();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function create(e: React.FormEvent) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const { id } = await api<{ id: string }>('/chambers', { method: 'POST', body: { name: name.trim() } });
      setName('');
      // The profile must include the new chamber before it can be selected.
      await refreshMe();
      select(`chamber:${id}`);
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={create} className="space-y-2">
      <h2 className="font-medium">Create a chamber</h2>
      <div className="flex flex-wrap gap-2">
        <div className="min-w-60 max-w-sm flex-1">
          <input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} aria-label="Chamber name" placeholder="Chamber name" className={inputCls} />
        </div>
        <button disabled={busy || !name.trim()} className={primaryBtn}>{busy ? 'Creating…' : 'Create'}</button>
      </div>
      <p className="text-xs text-stone-500">You become its Partner and can invite others.</p>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </form>
  );
}
