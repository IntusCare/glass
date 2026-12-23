import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./styles.css";

// The title is all a link preview can show, so it says nothing.
export const metadata: Metadata = {
  title: "⋅PHI⋅",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
