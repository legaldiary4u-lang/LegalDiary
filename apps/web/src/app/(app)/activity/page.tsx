import { ActivityView } from '@/components/ActivityView';

// Rendered only after the browser has restored the session, so Next has nothing to validate for instant navigation.
export const instant = false;

export default function ActivityPage() {
  return <ActivityView />;
}
