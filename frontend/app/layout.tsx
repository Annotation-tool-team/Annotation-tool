import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") ?? "localhost:3000";
  const baseUrl = new URL(`${host.startsWith("localhost") ? "http" : "https"}://${host}`);
  const title = "Annotate - Veri etiketleme çalışma alanı";
  const description = "Video oyunu envanterleri için hızlı, sade ve ekip odaklı veri etiketleme aracı.";
  return {
    metadataBase: baseUrl,
    title: { default: title, template: "%s | Annotate" },
    description,
    openGraph: { title, description, type: "website", images: [{ url: new URL("/og.png", baseUrl), width: 1200, height: 630, alt: "Annotate veri etiketleme aracı" }] },
    twitter: { card: "summary_large_image", title, description, images: [new URL("/og.png", baseUrl)] },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="tr"><body className={`${geistSans.variable} ${geistMono.variable}`}>{children}</body></html>;
}
