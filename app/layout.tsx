import type { ReactNode } from "react";

export const metadata = { title: "Sales OS" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body style={{ margin: "3rem auto", maxWidth: "32rem", padding: "0 1rem", fontFamily: "system-ui, sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
