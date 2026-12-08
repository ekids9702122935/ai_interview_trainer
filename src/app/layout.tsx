import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AI Interview Trainer — Open-Source AI Mock Interviewer',
  description:
    'Open-source AI mock interviewer with resume & job-description customization, text + voice interaction, and multi-provider cloud LLM support.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
