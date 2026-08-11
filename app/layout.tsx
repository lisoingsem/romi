import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
  title: {
    default: "ROMI — Your Khmer name, in Latin",
    template: "%s · ROMI",
  },
  description: "Convert Cambodian Khmer names to Latin spellings, refine the result, and remember your preference.",
  icons: {
    icon: "/favicon.png",
    shortcut: "/favicon.png",
  },
  openGraph: {
    title: "ROMI. Your Khmer name, in Latin.",
    description: "A fast, private romanization workspace for Cambodian names.",
    type: "website",
    images: [{ url: "/og.png", width: 1728, height: 910, alt: "ROMI — Your Khmer name, in Latin" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "ROMI. Your Khmer name, in Latin.",
    description: "A fast, private romanization workspace for Cambodian names.",
    images: ["/og.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
