'use client';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { today } from './dates';

interface DiaryCtx {
  date: string; setDate(d: string): void;
  version: number; bump(): void; // bump after any write so views refetch
  quickAddOpen: boolean; setQuickAddOpen(o: boolean): void;
}
const Ctx = createContext<DiaryCtx | null>(null);

export function DiaryProvider({ children }: { children: ReactNode }) {
  const [date, setDate] = useState(today());
  const [version, setVersion] = useState(0);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  return <Ctx.Provider value={{ date, setDate, version, bump: () => setVersion((v) => v + 1), quickAddOpen, setQuickAddOpen }}>{children}</Ctx.Provider>;
}
export const useDiary = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useDiary outside DiaryProvider');
  return c;
};
