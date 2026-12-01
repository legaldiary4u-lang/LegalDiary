import type { Metadata } from 'next';
import { AuthProvider } from '@/lib/auth';
import { WorkspaceProvider } from '@/lib/workspace';
import './globals.css';

export const metadata: Metadata = { title: 'Legal Diary', description: 'Case diary for lawyers' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
        <AuthProvider><WorkspaceProvider>{children}</WorkspaceProvider></AuthProvider>
      </body>
    </html>
  );
}
