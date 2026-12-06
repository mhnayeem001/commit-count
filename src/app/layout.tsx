import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DEVVERSE — Every Commit. Every Account. Your Entire Coding Story.",
  description:
    "Multi-account GitHub intelligence & developer analytics platform consolidating public and private repository activity across identities.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#09090B] text-zinc-100 font-sans antialiased selection:bg-emerald-500/20 selection:text-emerald-200">
        {children}
      </body>
    </html>
  );
}
