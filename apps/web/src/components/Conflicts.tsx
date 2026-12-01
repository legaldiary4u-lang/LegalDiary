'use client';
import { useEffect, useState } from 'react';
import type { Certainty, Conflict, ConflictSide, DraftClash, Hearing } from '@/lib/api';
import { fmtSlot } from '@/lib/dates';
import { useDiary } from '@/lib/diary';
import { useApi, useWorkspace } from '@/lib/workspace';

export const CERTAINTY_LABEL: Record<Certainty, string> = { CONFIRMED: 'Conflict', POSSIBLE: 'Possible conflict' };

/** The other booking. For a diary you cannot open, only that the lawyer is busy then. */
function Side({ side }: { side: ConflictSide }) {
  const { all } = useWorkspace();
  const slot = fmtSlot(side.session, side.time) || 'no time set';
  if (!side.visible) return <>busy in another diary ({slot})</>;
  const diary = all.find((w) => w.id === side.workspace)?.label;
  return <>{[side.caseTitle, side.court, slot, diary].filter(Boolean).join(' · ')}</>;
}

export function ConflictNotes({ clashes }: { clashes: DraftClash[] }) {
  if (!clashes.length) return null;
  return (
    <ul className="mt-3 space-y-1 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
      {clashes.map((c, i) => (
        <li key={i}><span className="font-medium">{CERTAINTY_LABEL[c.certainty]}:</span> <Side side={c.hearing} /></li>
      ))}
    </ul>
  );
}

/** The conflicts on one day, looked up by the id of a hearing in this diary. */
export function useDayConflicts(date: string) {
  const api = useApi();
  const { version } = useDiary();
  const [loaded, setLoaded] = useState<{ date: string; items: Conflict[]; failed: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    api<Conflict[]>(`/conflicts?from=${date}&to=${date}`)
      .then((items) => live && setLoaded({ date, items, failed: false }))
      .catch(() => live && setLoaded({ date, items: [], failed: true }));
    return () => { live = false; };
  }, [api, date, version]);

  const current = loaded?.date === date ? loaded : null;
  return {
    failed: current?.failed ?? false,
    /** Either side may be the hearing asked about, when both are in this diary. */
    of: (hearingId: string): DraftClash[] => (current?.items ?? []).flatMap(({ certainty, hearings }) =>
      hearings.flatMap((side, i) => (side.visible && side.hearingId === hearingId ? [{ certainty, hearing: hearings[1 - i] }] : []))),
  };
}

export interface HearingDraft {
  date: string; court: string; session: Hearing['session']; time: string | null; assignedLawyerId?: string; excludeHearingId?: string;
}

/** Warns, while a hearing is being filled in, that its lawyer is already booked. It never stops saving. */
export function DraftConflicts({ draft }: { draft: HearingDraft | null }) {
  const api = useApi();
  // The draft as text, so the check runs only when something in it changes.
  const body = draft ? JSON.stringify(draft) : '';
  const [checked, setChecked] = useState<{ body: string; clashes: DraftClash[] | null } | null>(null);

  useEffect(() => {
    if (!body) return;
    let live = true;
    // Waits for typing to pause.
    const timer = setTimeout(() => {
      api<DraftClash[]>('/conflicts/check', { method: 'POST', body: JSON.parse(body) as HearingDraft })
        .then((clashes) => live && setChecked({ body, clashes }))
        .catch(() => live && setChecked({ body, clashes: null }));
    }, 400);
    return () => { live = false; clearTimeout(timer); };
  }, [api, body]);

  // An answer about an earlier draft is not shown.
  if (!body || checked?.body !== body) return null;
  if (checked.clashes === null) return <p role="status" className="text-sm text-stone-500">Couldn’t check for conflicts. You can still save.</p>;
  return <div role="status"><ConflictNotes clashes={checked.clashes} /></div>;
}
