import { CauseList } from '@/components/CauseList';
import { DaySummary } from '@/components/DaySummary';

// The cause list renders only after the browser has restored the session, so Next
// has nothing to validate for instant navigation. The session cookie goes only to the API, so Next cannot read it.
export const instant = false;

export default function CauseListPage() {
  return <><DaySummary /><CauseList /></>;
}
