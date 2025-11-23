import * as React from 'react';
import { ReactNode } from "react";
import type { Viewport } from 'next';

import '@/styles/global.css';

import { AztecProvider } from "@/contexts/aztec-provider";
import { RoleProvider } from "@/contexts/role-context";

import { LocalizationProvider } from '@/components/core/localization-provider';
import { QueryProvider } from '@/components/core/query-provider';
import { ThemeProvider } from '@/components/core/theme-provider/theme-provider';

export const viewport = { width: 'device-width', initialScale: 1 } satisfies Viewport;

export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Suppress WalletConnect initialization errors in production */}
        {process.env.NODE_ENV === 'production' && (
          <script
            dangerouslySetInnerHTML={{
              __html: `
                // Suppress unhandled promise rejections from WalletConnect
                window.addEventListener('unhandledrejection', function(event) {
                  if (event.reason && (
                    event.reason.message?.includes('Initialization failed') ||
                    event.reason.message?.includes('generateKey') ||
                    event.reason.stack?.includes('WalletConnect') ||
                    event.reason.stack?.includes('content.ts') ||
                    event.reason.stack?.includes('inpage.ts')
                  )) {
                    event.preventDefault();
                    return false;
                  }
                });
              `,
            }}
          />
        )}
      </head>
      <body>
          <LocalizationProvider>
            <QueryProvider>
              <AztecProvider>
                <RoleProvider>
                <ThemeProvider>{children}</ThemeProvider>
                </RoleProvider>
              </AztecProvider>
            </QueryProvider>
          </LocalizationProvider>
      </body>
    </html>
  );
}
