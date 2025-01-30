'use client';

import './globals.css';
import { AuthProvider } from '@/lib/auth-context';
import { ToastContextProvider } from '@/lib/toast-context';
import { PostHogProvider } from 'posthog-js/react';

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full m-0 p-0">
        <PostHogProvider apiKey="phc_EmAOlNQEP05uUYO6k5vKGmZnQo15DmfZ5yLsBMd7qTQ">
          <AuthProvider>
            <ToastContextProvider>
              {children}
            </ToastContextProvider>
          </AuthProvider>
        </PostHogProvider>
      </body>
    </html>
  );
}