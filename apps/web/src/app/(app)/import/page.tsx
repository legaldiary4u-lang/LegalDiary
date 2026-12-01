import { ImportView } from '@/components/ImportView';

// Rendered only after the browser has restored the session, so Next has nothing to validate for instant navigation.
export const instant = false;

export default function ImportPage() {
  return <ImportView />;
}
