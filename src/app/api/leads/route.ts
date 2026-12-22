import { NextResponse } from "next/server";
import { quienPide } from "@/lib/acceso";
import { cambiarEstadoLead, leads, type EstadoLead } from "@/lib/leads";

/** Los leads que registran DIANA y VENUS en la visita pública (solo el dueño). */

export async function GET(req: Request) {
  if (quienPide(req)?.rol !== "dueno") return NextResponse.json({ error: "Solo el dueño." }, { status: 403 });
  return NextResponse.json({ items: leads().map(({ visitante: _v, ...l }) => l) });
}

export async function PATCH(req: Request) {
  if (quienPide(req)?.rol !== "dueno") return NextResponse.json({ error: "Solo el dueño." }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { id?: string; estado?: EstadoLead };
  try {
    cambiarEstadoLead(String(b.id ?? ""), b.estado as EstadoLead);
    return NextResponse.json({ items: leads().map(({ visitante: _v, ...l }) => l) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se pudo." }, { status: 400 });
  }
}
