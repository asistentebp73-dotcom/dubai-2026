import fs from "fs";
import { NextResponse } from "next/server";
import { CEREBROS, estadoPublico, guardarConfig, guardarLimites, MODELOS, MODELOS_GEMINI, type Config, type Limites } from "@/lib/config";
import { usoDeHoy } from "@/lib/uso";

function estado() {
  return { ...estadoPublico(), usoHoy: usoDeHoy() };
}

export async function GET() {
  return NextResponse.json(estado());
}

export async function POST(req: Request) {
  const body = (await req.json()) as Partial<Config> & { limites?: Partial<Limites> };
  const campos = ["anthropicKey", "anthropicModel", "elevenKey", "elevenVoz", "composioKey", "vertexKeyFile", "vertexRegion", "cerebro", "geminiModel"] as const;
  const permitido: Partial<Record<(typeof campos)[number], string>> = {};
  for (const k of campos) {
    if (typeof body[k] === "string") permitido[k] = body[k];
  }
  if (permitido.anthropicModel && !MODELOS.includes(permitido.anthropicModel.trim())) {
    return NextResponse.json({ error: "Modelo no válido" }, { status: 400 });
  }
  if (permitido.geminiModel && !MODELOS_GEMINI.includes(permitido.geminiModel.trim())) {
    return NextResponse.json({ error: "Modelo de Gemini no válido" }, { status: 400 });
  }
  if (permitido.cerebro && !CEREBROS.includes(permitido.cerebro.trim())) {
    return NextResponse.json({ error: "Cerebro no válido" }, { status: 400 });
  }
  const archivo = permitido.vertexKeyFile?.trim();
  if (archivo && (!/\.json$/i.test(archivo) || !fs.existsSync(archivo) || !fs.statSync(archivo).isFile())) {
    return NextResponse.json({ error: "La cuenta de servicio tiene que ser un archivo .json que exista en el servidor." }, { status: 400 });
  }
  guardarConfig(permitido);
  if (body.limites && typeof body.limites === "object") guardarLimites(body.limites);
  return NextResponse.json(estado());
}
