import type { Metadata, Viewport } from 'next';
import { Caprasimo, Instrument_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { Footer } from './footer';
import './globals.css';

const display = Caprasimo({ subsets: ['latin'], weight: '400', variable: '--font-display' });
const sans = Instrument_Sans({ subsets: ['latin'], variable: '--font-sans' });

export const metadata: Metadata = {
  title: { default: 'Stemshits', template: '%s | Stemshits' },
  description: 'Músicas sem nome, separadas em pacotes. Cada uma começa só com a bateria. Descubra qual é antes de a voz entrar.',
};

export const viewport: Viewport = { themeColor: '#0f0906' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={`${display.variable} ${sans.variable}`}>
      <body>
        {children}
        <Footer />
      </body>
    </html>
  );
}
