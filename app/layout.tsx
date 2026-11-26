import type { ReactNode } from "react";
import { GeistSans } from "geist/font/sans";
import "./globals.css";

export const metadata = { title: "Sales OS" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={GeistSans.variable}>
      <body>{children}</body>
    </html>
  );
}
