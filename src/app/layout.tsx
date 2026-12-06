import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PYMIA.LAT HQ",
  description: "La oficina de agentes de IA de Pymia.Lat",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
