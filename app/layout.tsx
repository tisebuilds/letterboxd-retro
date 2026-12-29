import type { Metadata, Viewport } from "next";
import { Homemade_Apple } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";

const inter = localFont({
  src: "./fonts/inter-latin.woff2",
  variable: "--font-sans",
  display: "swap",
  weight: "100 900",
});

const jetbrainsMono = localFont({
  src: "./fonts/jetbrains-mono-latin.woff2",
  variable: "--font-mono",
  display: "swap",
  weight: "100 800",
});

const dmSans = localFont({
  src: [
    {
      path: "./fonts/dm-sans-latin.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "./fonts/dm-sans-latin.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-polaroid",
  display: "swap",
});

const instrumentSerif = localFont({
  src: "./fonts/instrument-serif-latin.woff2",
  variable: "--font-serif",
  display: "swap",
  weight: "400",
});

const playfairDisplay = localFont({
  src: "./fonts/playfair-display-latin.woff2",
  variable: "--font-display",
  display: "swap",
  weight: "700",
});

const caveat = localFont({
  src: "./fonts/caveat-latin.woff2",
  variable: "--font-hand",
  display: "swap",
  weight: "400",
});

const homemadeApple = Homemade_Apple({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-card-hand",
  display: "swap",
});

export const metadata: Metadata = {
  title: "tisebuilds / films",
  description: "Personal film diary from Letterboxd",
};

export const viewport: Viewport = {
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} ${dmSans.variable} ${instrumentSerif.variable} ${playfairDisplay.variable} ${caveat.variable} ${homemadeApple.variable} min-h-dvh min-h-screen antialiased`}
        style={{ fontFamily: "var(--font-sans), system-ui, sans-serif" }}
      >
        {children}
      </body>
    </html>
  );
}
