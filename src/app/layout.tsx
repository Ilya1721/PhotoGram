import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PhotoGram — share a moment",
  description: "A little inspiration, every day.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
