import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Berry Check - Free Website Audit | Superberry",
  description: "Free website audit tool. 50+ checks across SEO, performance, content, links, and AI search readiness. By Superberry.",
  openGraph: {
    title: "Berry Check - Free Website Audit",
    description: "50+ checks across SEO, performance, content, links, and AI search readiness.",
    url: "https://audit.superberry.io",
    siteName: "Berry Check by Superberry",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-full flex flex-col antialiased">{children}</body>
    </html>
  );
}
