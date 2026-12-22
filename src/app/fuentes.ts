import { Hanken_Grotesk, Instrument_Serif } from "next/font/google";

/** Las mismas letras que pymia.lat: Hanken Grotesk para todo e Instrument Serif (cursiva) para los acentos. */
export const sans = Hanken_Grotesk({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-sans", display: "swap" });
export const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-serif", display: "swap" });
