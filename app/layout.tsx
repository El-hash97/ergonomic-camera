import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'EPSD Sunter#2 Ergonomi Camera AI Assessment',
  description: 'Asesmen ergonomi berbasis deteksi pose',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
