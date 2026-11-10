import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";
import "./globals.css";
import { LanguageProvider } from "@/context/LanguageContext";
import Toaster from "@/components/ui/Toaster";
import QueryProvider from "@/context/QueryProvider";
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';

const font = Outfit({ 
  subsets: ["latin"],
  variable: "--font-outfit",
});

export const metadata: Metadata = {
  title: "Smart Attendance System",
  description: "Attendance management for Eastern International University",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html lang={locale}>
      <body className={`${font.variable} font-sans overflow-x-hidden w-full`}>
        <NextIntlClientProvider messages={messages}>
          <QueryProvider>
            <LanguageProvider>
              {children}
              <Toaster />
            </LanguageProvider>
          </QueryProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
