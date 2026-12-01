import type { Metadata } from 'next';
import { InviteView } from '@/components/InviteView';

export const metadata: Metadata = { title: 'Chamber invite · Legal Diary' };

export default function InvitePage() {
  return <InviteView />;
}
