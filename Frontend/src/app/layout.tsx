import type { Metadata, Viewport } from "next";
import { Toaster } from "@/components/ui/sonner";
import { GoogleAnalytics } from "@/components/analytics/GoogleAnalytics";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://usekredibly.com"),
  alternates: {
    canonical: "./",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Kredibly",
  },
  title: "Kredibly — Build Your Official Online Store in 2 Minutes",
  description:
    "Create a free online store in 2 minutes. Share your link on WhatsApp, Instagram & TikTok, accept Paystack payments, and get paid straight to your bank.",
  keywords: [
    "online store builder Nigeria",
    "sell on WhatsApp",
    "sell on Instagram Nigeria",
    "e-commerce storefront",
    "social commerce Nigeria",
    "bio link shop",
    "Bumpa alternative",
    "Catlog alternative",
    "create free online store",
    "Kredibly",
  ],
  verification: {
    google: "google4d682cf168a8ae73",
    other: {
      "facebook-domain-verification": "2s0jt80h2mu4iv9nt4dbvkriibdva2",
      "msvalidate.01": "CF087A315750A3FAC29C358A06F8001D",
    },
  },
  icons: {
    icon: [
      { url: "/favicon.ico?v=2" },
      { url: "/favicon-16x16.png?v=2", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png?v=2", sizes: "32x32", type: "image/png" },
      { url: "/android-chrome-192x192.png?v=2", sizes: "192x192", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png?v=2", sizes: "180x180", type: "image/png" },
    ],
    shortcut: [{ url: "/favicon.ico?v=2" }],
  },
  manifest: "/site.webmanifest?v=2",
  openGraph: {
    title: "Kredibly — Build Your Official Online Store in 2 Minutes",
    description:
      "Create a free online store in 2 minutes. Sell on WhatsApp, Instagram & TikTok, accept Paystack payments, and get paid straight to your bank.",
    url: "https://usekredibly.com",
    siteName: "Kredibly",
    images: [
      {
        url: "/krediblyoriginal.jpeg?v=2",
        width: 1024,
        height: 1024,
        alt: "Kredibly Platform",
      },
    ],
    locale: "en_NG",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Kredibly — Build Your Official Online Store in 2 Minutes",
    description:
      "Create a free online store in 2 minutes. Sell on WhatsApp, Instagram & TikTok, accept Paystack payments, and get paid straight to your bank.",
    images: ["/krediblyoriginal.jpeg?v=2"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Kredibly",
      url: "https://usekredibly.com",
      description:
        "Create a free online store in 2 minutes. Share your link on WhatsApp, Instagram & TikTok, accept Paystack payments, and get paid straight to your bank.",
    },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "Kredibly",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web, iOS, Android",
      url: "https://usekredibly.com",
      description:
        "Create a free online store in 2 minutes. Share your link on WhatsApp, Instagram & TikTok, accept Paystack payments, and get paid straight to your bank.",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "NGN",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Kredibly",
      legalName: "Akinbyte Technologies Limited",
      url: "https://usekredibly.com",
      logo: {
        "@type": "ImageObject",
        url: "https://usekredibly.com/android-chrome-512x512.png?v=2",
        width: 512,
        height: 512,
      },
      image: "https://usekredibly.com/krediblyoriginal.jpeg?v=2",
      email: "support@usekredibly.com",
      sameAs: [
        "https://www.instagram.com/usekredibly",
        "https://x.com/usekredibly",
      ],
      areaServed: {
        "@type": "Country",
        name: "Nigeria",
      },
    },
  ];

  return (
    <html lang="en">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      </head>
      <body className="font-sans antialiased selection:bg-brand-500 selection:text-white">
        <GoogleAnalytics />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
