'use client';
import { useEffect, type ReactNode } from 'react';
import { headingCls, overlayCls, panelCls } from '@/components/ui';

export function Modal({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose(): void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className={overlayCls} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label={title} className={panelCls}>
        <div>
          <h2 className={`text-lg ${headingCls}`}>{title}</h2>
          {subtitle && <p className="text-sm text-fg-muted">{subtitle}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}
