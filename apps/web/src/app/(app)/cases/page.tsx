import { CaseDirectory } from '@/components/CaseDirectory';

// The case directory renders only after the browser has restored the session, so Next
// has nothing to validate for instant navigation. The session cookie goes only to the API, so Next cannot read it.
export const instant = false;

export default function CasesPage() {
  return <CaseDirectory />;
}
