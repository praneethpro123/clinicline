import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'ClinicLine — Lightweight browser receptionist for clinics',
    template: '%s · ClinicLine',
  },
  description:
    'ClinicLine is a lightweight browser receptionist for clinics. It answers calls by voice or text, books appointments 24/7, and shows every call and booking in one simple dashboard.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0e5a4f',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
