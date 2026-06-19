import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import IdleTimeout from "@/components/idletimeout";
import { normalizeViewMode, VIEW_MODE_COOKIE } from "@/lib/view-mode";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "JR Online",
  description: "Job Request Management System",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const viewMode = normalizeViewMode(cookieStore.get(VIEW_MODE_COOKIE)?.value);

  return (
    <html
      lang="th"
      data-view-mode={viewMode}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <IdleTimeout />
        {children}
      </body>
    </html>
  );
}
