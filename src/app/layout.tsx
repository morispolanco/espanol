import type { Metadata } from "next";
import { Inter, Newsreader } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Taller de escritura · Manual de estilo de Moris Polanco",
  description:
    "Aplicación de escritura en español basada en el Manual de estilo para la escritura de textos en español (v1.4) con modelos abiertos vía OpenRouter.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${inter.variable} ${newsreader.variable}`}>
      <body className="bg-ivory text-ink font-sans antialiased">{children}</body>
    </html>
  );
}
