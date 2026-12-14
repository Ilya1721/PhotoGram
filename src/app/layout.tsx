import type { Metadata } from "next";
import { PhotoGramShell } from "@/components/PhotoGramShell";
import "./globals.css";

export const metadata: Metadata = {
  title: "PhotoGram — share a moment",
  description: "A little inspiration, every day.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <PhotoGramShell>{children}</PhotoGramShell>
      </body>
    </html>
  );
}
