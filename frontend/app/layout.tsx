import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ReTrace",
  description: "Verifiable Digital Chain of Custody & Mass Balance Validation",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased font-sans">{children}</body>
    </html>
  );
}
