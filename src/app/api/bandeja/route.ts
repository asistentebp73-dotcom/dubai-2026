import { NextResponse } from "next/server";
import { bandeja, resolver } from "@/lib/bandeja";

/** La bandeja del dueño: lo urgente o relevante que le escalan sus agentes. */

export async function GET() {
  return NextResponse.json({ items: bandeja() });
}

export async function PATCH(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { id?: string; resuelto?: boolean };
  try {
    resolver(String(b.id ?? ""), b.resuelto !== false);
    return NextResponse.json({ items: bandeja() });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se pudo." }, { status: 400 });
  }
}
