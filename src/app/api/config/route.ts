import { NextResponse } from "next/server";
import { estadoPublico, guardarConfig, MODELOS, type Config } from "@/lib/config";

export async function GET() {
  return NextResponse.json(estadoPublico());
}

export async function POST(req: Request) {
  const body = (await req.json()) as Partial<Config>;
  const permitido: Partial<Record<"anthropicKey" | "anthropicModel" | "elevenKey" | "elevenVoz" | "composioKey", string>> = {};
  for (const k of ["anthropicKey", "anthropicModel", "elevenKey", "elevenVoz", "composioKey"] as const) {
    if (typeof body[k] === "string") permitido[k] = body[k];
  }
  if (permitido.anthropicModel && !MODELOS.includes(permitido.anthropicModel.trim())) {
    return NextResponse.json({ error: "Modelo no válido" }, { status: 400 });
  }
  guardarConfig(permitido);
  return NextResponse.json(estadoPublico());
}
