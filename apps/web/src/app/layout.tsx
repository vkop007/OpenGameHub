import React from "react";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SiteHeader, SiteFooter } from "@/components/site-layout";

const description =
  "Discover independent browser games, play instantly, and help build an open-source game library. One game, one folder.";

export const metadata: Metadata = {
  title: "OpenGameHub — Play more, build together",
  description,
  applicationName: "OpenGameHub",
  openGraph: {
    siteName: "OpenGameHub",
    type: "website",
    title: "OpenGameHub — Play more, build together",
    description
  },
  twitter: {
    card: "summary",
    title: "OpenGameHub — Play more, build together",
    description
  }
};

export const viewport: Viewport = {
  themeColor: "#0c0d10",
  colorScheme: "dark"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preload" href="/fonts/Geist-Variable.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body className="relative flex min-h-screen flex-col bg-canvas font-sans text-fg antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-accent-ink"
        >
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" tabIndex={-1} className="relative z-10 flex-1 outline-none">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
