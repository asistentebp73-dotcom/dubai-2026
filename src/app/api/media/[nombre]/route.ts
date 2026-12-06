import fs from "fs";
import path from "path";
import { DIR_GENERADOS } from "@/lib/vertex";

/** Sirve las imágenes y videos que generan los agentes (guardados en .data/generados). */
const TIPOS: Record<string, string> = { png: "image/png", mp4: "video/mp4" };

export async function GET(_req: Request, { params }: { params: Promise<{ nombre: string }> }) {
  const { nombre } = await params;
  // Solo nombres generados por la app: nada de rutas ni ".." que salgan de la carpeta.
  const m = /^[a-z0-9-]+\.(png|mp4)$/i.exec(nombre);
  if (!m) return new Response("No encontrado", { status: 404 });
  const archivo = path.join(DIR_GENERADOS, nombre);
  if (!fs.existsSync(archivo)) return new Response("No encontrado", { status: 404 });
  return new Response(fs.readFileSync(archivo), {
    headers: { "Content-Type": TIPOS[m[1].toLowerCase()], "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
