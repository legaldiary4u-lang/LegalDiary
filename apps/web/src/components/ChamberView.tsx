'use client';
import { useState } from 'react';
import { CreateChamber } from '@/components/CreateChamber';
import { Invites } from '@/components/Invites';
import { Members } from '@/components/Members';
import { headingCls, secondaryBtn } from '@/components/ui';
import { useWorkspace } from '@/lib/workspace';

export function ChamberView() {
  const { current, can } = useWorkspace();
  const [adding, setAdding] = useState(false);

  if (!current.chamberId) {
    return (
      <div className="space-y-4">
        <h1 className={`text-xl ${headingCls}`}>Chambers</h1>
        <p className="text-sm text-fg-muted">A chamber is a diary shared with your colleagues. Your personal diary stays private. To open a chamber you belong to, choose it at the top of the page.</p>
        <CreateChamber />
      </div>
    );
  }
  return (
    <div className="space-y-8">
      <h1 className={`text-xl ${headingCls}`}>{current.label}</h1>
      <Members />
      {can('member:manage') && <Invites />}
      {adding ? <CreateChamber /> : <button onClick={() => setAdding(true)} className={secondaryBtn}>Create another chamber</button>}
    </div>
  );
}
