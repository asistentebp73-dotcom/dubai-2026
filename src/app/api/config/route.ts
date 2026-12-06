import { NextResponse } from "next/server";
import { estadoPublico, guardarConfig, MODELOS, type Config } from "@/lib/config";

export async function GET() {
  return NextResponse.json(estadoPublico());
}

export async function POST(req: Request) {
  const body = (await req.json()) as Partial<Config>;
  const campos = ["anthropicKey", "anthropicModel", "elevenKey", "elevenVoz", "composioKey", "vertexKeyFile", "vertexRegion", "cerebro"] as const;
  const permitido: Partial<Record<(typeof campos)[number], string>> = {};
  for (const k of campos) {
    if (typeof body[k] === "string") permitido[k] = body[k];
  }
  if (permitido.anthropicModel && !MODELOS.includes(permitido.anthropicModel.trim())) {
    return NextResponse.json({ error: "Modelo no válido" }, { status: 400 });
  }
  if (permitido.cerebro && !["vertex", "anthropic"].includes(permitido.cerebro.trim())) {
    return NextResponse.json({ error: "Cerebro no válido" }, { status: 400 });
  }
  guardarConfig(permitido);
  return NextResponse.json(estadoPublico());
}
