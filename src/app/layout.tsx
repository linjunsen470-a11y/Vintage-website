import type { Metadata } from "next";
import { DM_Sans, IBM_Plex_Mono, Newsreader } from "next/font/google";
import "./globals.css";

const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  display: "swap",
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  variable: "--font-ibm-plex-mono",
  display: "swap",
  weight: ["400", "500", "600"],
});

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL || "https://realismthriftglobal.com";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default:
      "Realism Thrift Global — Factory-Direct Vintage Hoodie & Trouser Bales",
    template: "%s | Realism Thrift Global",
  },
  description:
    "Factory-direct vintage hoodie and trouser bales graded by flat-laid US/EU measurements. Trial bales from 15 kg, Air & Sea-Truck DDP landed pricing, and pre-shipment video approval.",
  openGraph: {
    type: "website",
    siteName: "Realism Thrift Global",
    title:
      "Realism Thrift Global — Factory-Direct Vintage Hoodie & Trouser Bales",
    description:
      "Transparent vintage wholesale from our Mainland China sorting floor. Measured US/EU sizing, Air & Sea-Truck DDP calculator, and pre-shipment video sign-off.",
    images: [{ url: "/images/hero-bale-warehouse.jpg", width: 1400, height: 1050 }],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${dmSans.variable} ${ibmPlexMono.variable}`}
    >
      <body className="min-h-dvh bg-paper text-ink antialiased selection:bg-forest selection:text-paper">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:bg-forest focus:px-4 focus:py-2 focus:text-sm focus:text-paper"
        >
          Skip to main content
        </a>
        {process.env.NEXT_PUBLIC_READ_ONLY_PREVIEW === "true" && (
          <p id="preview" className="bg-forest p-2 text-center text-sm text-paper">
            Sample catalog · Orders, inquiries and messaging are disabled in this preview.
          </p>
        )}
        {children}
      </body>
    </html>
  );
}
