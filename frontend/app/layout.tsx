import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Plastic Waste Tracker",
  description: "Don't just track plastic collected. Track where it goes.",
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
