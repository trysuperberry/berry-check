import type { Metadata } from "next";
import "./globals.css";

const title = "Berry Check: Free SEO and AI Search Website Audit | Superberry";
const description = "Free website audit by Superberry. Checks your SEO, speed, content, links and AI search readiness, and shows what to fix first.";

export const metadata: Metadata = {
  title,
  description,
  metadataBase: new URL("https://audit.superberry.io"),
  alternates: { canonical: "/" },
  icons: { icon: "https://superberry.io/wp-content/uploads/2026/11/superberry-icon-150x150.png" },
  openGraph: { title, description, url: "/", siteName: "Berry Check by Superberry", type: "website" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Anton&family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet" />
        <script src="https://www.google.com/recaptcha/api.js?render=explicit" async defer></script>
      </head>
      <body>{children}</body>
    </html>
  );
}
