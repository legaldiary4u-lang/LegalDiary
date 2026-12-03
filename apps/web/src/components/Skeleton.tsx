import { skeletonCls, surfaceCls } from '@/components/ui';

/** A grey block. Give it the size of the content it stands in for, so nothing moves when the content arrives. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`${skeletonCls} ${className}`} />;
}

/** Placeholder rows for a list that is loading. Screen readers hear "Loading…" once. */
export function SkeletonRows({ rows = 3, className = '' }: { rows?: number; className?: string }) {
  return (
    <div role="status" className={`space-y-3 ${className}`}>
      <span className="sr-only">Loading…</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} aria-hidden="true" className={`space-y-2 p-4 ${surfaceCls}`}>
          <Skeleton className="h-4 w-2/5" />
          <Skeleton className="h-3 w-3/5" />
          <Skeleton className="h-3 w-1/4" />
        </div>
      ))}
    </div>
  );
}
