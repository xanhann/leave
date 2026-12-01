import type { Metadata } from "next";
import { Geist, Geist_Mono, Dancing_Script } from "next/font/google";
import "./globals.css";
import { Suspense } from "react";
import { Nav } from "@/components/nav";
import { createAuthServerClient } from "@/lib/supabase/auth-server-client";
import { getStaffRole } from "@/lib/data/staff";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const dancingScript = Dancing_Script({
  variable: "--font-cursive",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: "Leave Application — Audit Service",
  description: "Apply for leave online.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const authClient = await createAuthServerClient();
  const { data: { user } } = await authClient.auth.getUser();
  const role = user ? await getStaffRole(user.id) : null;

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${dancingScript.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        {user && (
          // useSearchParams in the nav needs a Suspense boundary.
          <Suspense fallback={<div className="no-print h-[61px] bg-brand-ink" />}>
            <Nav email={user.email ?? null} role={role} />
          </Suspense>
        )}
        {children}
      </body>
    </html>
  );
}
