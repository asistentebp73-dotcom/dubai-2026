import type { Metadata } from "next";
import { sans, serif } from "./fuentes";
import "./globals.css";

export const metadata: Metadata = {
  title: "PYMIA.LAT",
  description: "La oficina de agentes de IA de Pymia.Lat",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${sans.variable} ${serif.variable}`}>
      <body>{children}</body>
    </html>
  );
}
