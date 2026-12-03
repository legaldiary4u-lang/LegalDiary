import type { Metadata } from 'next';
import { Inter, Source_Serif_4 } from 'next/font/google';
import { AuthProvider } from '@/lib/auth';
import { WorkspaceProvider } from '@/lib/workspace';
import './globals.css';

// Self-hosted by Next at build time. The CSS variables are mapped to `font-sans` and `font-display` in `globals.css`.
const sans = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });
const serif = Source_Serif_4({ subsets: ['latin'], display: 'swap', variable: '--font-source-serif' });

export const metadata: Metadata = { title: 'Legal Diary', description: 'Case diary for lawyers' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`h-full antialiased ${sans.variable} ${serif.variable}`}>
      <body className="min-h-full bg-canvas text-fg">
        <AuthProvider><WorkspaceProvider>{children}</WorkspaceProvider></AuthProvider>
      </body>
    </html>
  );
}
