import { NextResponse } from "next/server";
import { actualizar, borrar, calendario, ediciones, guardarPerfil, perfiles, portada, redactar } from "@/lib/newsletters";
import { topeAlcanzado, sumarUso } from "@/lib/uso";
import { cuentaVertex } from "@/lib/vertex";

/**
 * Los newsletters de LinkedIn del dueño, que escribe SOLÓN (equipo de redes):
 * calendario, ediciones (borradores y publicadas), portada y edición a mano.
 */

export const maxDuration = 600;

function estado() {
  const eds = ediciones();
  return {
    newsletters: perfiles().map((p) => ({ id: p.id, nombre: p.nombre, url: p.url, dia: p.dia, descripcion: p.descripcion, calendario: calendario(p, eds) })),
    ediciones: eds,
  };
}

export async function GET() {
  return NextResponse.json(estado());
}

function error(e: unknown, status = 400) {
  return NextResponse.json({ error: e instanceof Error ? e.message : "No se pudo." }, { status });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { accion?: string; newsletter?: string; tema?: string; id?: string; dia?: number };
  try {
    if (b.accion === "dia") {
      guardarPerfil(String(b.newsletter ?? ""), { dia: Number(b.dia) });
      return NextResponse.json(estado());
    }
    if (!cuentaVertex()) return error(new Error("Configurá Vertex en ⚙ Ajustes: SOLÓN escribe con Gemini."), 412);
    if (b.accion === "redactar") {
      await redactar(String(b.newsletter ?? ""), typeof b.tema === "string" && b.tema.trim() ? b.tema.trim().slice(0, 600) : undefined);
    } else if (b.accion === "portada") {
      const tope = topeAlcanzado("imagenes");
      if (tope) return error(new Error(tope), 429);
      await portada(String(b.id ?? ""));
      sumarUso("imagenes");
    } else return error(new Error("Acción desconocida."));
    return NextResponse.json(estado());
  } catch (e) {
    return error(e, 500);
  }
}

export async function PATCH(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { id?: string; cambios?: Parameters<typeof actualizar>[1] };
  try {
    actualizar(String(b.id ?? ""), b.cambios ?? {});
    return NextResponse.json(estado());
  } catch (e) {
    return error(e);
  }
}

export async function DELETE(req: Request) {
  borrar(new URL(req.url).searchParams.get("id") ?? "");
  return NextResponse.json(estado());
}
