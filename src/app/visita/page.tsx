import type { Metadata } from "next";
import { TowerCanvas } from "../agentes-pymia/TowerCanvas";

export const metadata: Metadata = {
  title: "Visitá nuestras oficinas en Dubái · PYMIA.LAT",
  description: "Recorré la torre de PYMIA.LAT, donde 21 expertos de inteligencia artificial trabajan para las pymes de Latinoamérica. DIANA te recibe en recepción.",
  openGraph: {
    title: "Visitá nuestras oficinas en Dubái · PYMIA.LAT",
    description: "21 expertos de IA para pymes de Latinoamérica. Recorré la torre y conversá con recepción.",
    images: ["/pymia/dubai-skyline.webp"],
  },
};

/** La visita pública: sin cuenta, recorre la torre y habla con DIANA y VENUS. */
export default function Visita() {
  return <TowerCanvas modo="visita" />;
}
