import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Manrope } from "next/font/google";
import "./globals.css";
import { siteConfig } from "@/config/site";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ThemeProvider } from "@/components/ThemeProvider";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.canonicalDomain),
  title: {
    default: `${siteConfig.name} — Independent Digital Fabrication Studio`,
    template: `%s — ${siteConfig.name}`,
  },
  description:
    "3D printing, resin printing, laser cutting, and CNC milling. Upload a design for a real studio estimate, or share an idea and we'll engineer the part with you. Independent digital fabrication studio in India.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: `${siteConfig.name} — Your file. Our machines.`,
    description:
      "3D printing, resin printing, laser cutting, and CNC milling. Upload a file for a studio estimate, or share an idea and we'll engineer the part with you.",
    url: siteConfig.canonicalDomain,
    siteName: siteConfig.name,
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#101010",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${manrope.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("susi-theme");if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t;}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="flex min-h-dvh flex-col bg-[#101010] text-[#F6F3EC] antialiased">
        <ThemeProvider>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-[#FF641E] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#101010]"
          >
            Skip to main content
          </a>
          <SiteHeader />
          <main id="main-content" className="flex-1">
            {children}
          </main>
          <SiteFooter />
        </ThemeProvider>
      </body>
    </html>
  );
}
