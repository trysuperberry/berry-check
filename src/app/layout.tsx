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
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&family=Poppins:wght@300;400;500;600&display=swap" rel="stylesheet" />
        <script src="https://www.google.com/recaptcha/api.js" async defer></script>
      </head>
      <body className="min-h-full flex flex-col antialiased">{children}</body>
    </html>
  );
}
