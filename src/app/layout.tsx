import type { Metadata } from 'next';
import { Oswald, Public_Sans } from 'next/font/google';
import { StoreProvider } from '@/lib/store';
import './globals.css';

const oswald = Oswald({ variable: '--font-oswald', subsets: ['latin', 'latin-ext'], weight: ['500', '600', '700'] });
const publicSans = Public_Sans({ variable: '--font-public-sans', subsets: ['latin', 'latin-ext'], weight: ['400', '600', '700', '800'] });

export const metadata: Metadata = {
  title: 'saasAuto — Aujourd’hui au comptoir',
  description: 'Location courte & moyenne durée : remises, retours, échéances et états des lieux.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning className={`${oswald.variable} ${publicSans.variable} h-full antialiased`}>
      <body className="min-h-full">
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
