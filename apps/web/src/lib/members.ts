'use client';
import { useEffect, useState } from 'react';
import type { Member } from './api';
import { useApi, useWorkspace } from './workspace';

/** Members of a chamber workspace. Empty for a personal diary, null while loading. */
export function useMembers(workspaceId?: string, version = 0) {
  const { current } = useWorkspace();
  const id = workspaceId ?? current.id;
  const api = useApi(id);
  const personal = id === 'personal';
  const [loaded, setLoaded] = useState<{ id: string; members: Member[]; error: string } | null>(null);

  useEffect(() => {
    if (personal) return;
    let live = true;
    api<Member[]>('/members')
      .then((members) => live && setLoaded({ id, members, error: '' }))
      .catch((e: Error) => live && setLoaded({ id, members: [], error: e.message }));
    return () => { live = false; };
  }, [api, id, personal, version]);

  if (personal) return { members: [] as Member[], error: '' };
  // Results for another workspace count as still loading.
  return loaded?.id === id ? { members: loaded.members, error: loaded.error } : { members: null, error: '' };
}
