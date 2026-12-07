import { NextResponse } from "next/server";
import { bandeja } from "@/lib/bandeja";
import { CRITERIOS, NOMBRE_CRITERIO, NOTA_MINIMA } from "@/lib/calidad";
import { cuentaVertex } from "@/lib/vertex";
import { guardarMarca, leerMarca } from "@/lib/marca";
import { actualizarPieza, anotarMetrica, borrarPieza, datos, informeSemanal, medioDePieza, planSemanal, producir, producirIdea, RITMO, type Pieza } from "@/lib/redes";
import { REDES, type RedId } from "@/lib/redes-equipo";
import { usoDeHoy } from "@/lib/uso";
import { limitesDe } from "@/lib/config";

/**
 * La sala de redes: el equipo home office, su producción, el plan, las
 * métricas, el informe para ATHENA y la bandeja del dueño.
 *
 * POST { accion: "pieza" | "idea" } responde en NDJSON: una línea por paso
 * ({ aviso }) y al final { pieza } o { error }, porque tarda de 1 a 3 minutos.
 */

export const maxDuration = 600;

function estado() {
  const d = datos();
  const m = leerMarca();
  return {
    vertex: Boolean(cuentaVertex()),
    redes: REDES.map(({ id, nombre, publicar, formatos }) => ({ id, nombre, publicar, formatos })),
    ritmo: RITMO,
    criterios: Object.keys(CRITERIOS).map((k) => ({ id: k, nombre: NOMBRE_CRITERIO[k as keyof typeof CRITERIOS], que: CRITERIOS[k as keyof typeof CRITERIOS] })),
    notaMinima: NOTA_MINIMA,
    marca: m ? { cuentas: m.cuentas, marcas: m.marcas.map(({ id, nombre, web }) => ({ id, nombre, web })), pilares: m.pilares } : null,
    piezas: d.piezas,
    plan: d.plan,
    metricas: d.metricas,
    informes: d.informes,
    bandeja: bandeja(),
    uso: { hoy: usoDeHoy(), limites: limitesDe() },
  };
}

export async function GET() {
  return NextResponse.json(estado());
}

function error(e: unknown, status = 400) {
  return NextResponse.json({ error: e instanceof Error ? e.message : "No se pudo." }, { status });
}

/** Corre una producción larga y la va contando en NDJSON. */
function enVivo(trabajo: (avisar: (t: string) => void) => Promise<Pieza>) {
  const enc = new TextEncoder();
  const cuerpo = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      const linea = (o: object) => {
        try {
          ctrl.enqueue(enc.encode(`${JSON.stringify(o)}\n`));
        } catch {}
      };
      try {
        const pieza = await trabajo((aviso) => linea({ aviso }));
        linea({ pieza });
      } catch (e) {
        linea({ error: e instanceof Error ? e.message : "No se pudo." });
      } finally {
        try {
          ctrl.close();
        } catch {}
      }
    },
  });
  return new Response(cuerpo, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache" } });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const accion = String(b.accion ?? "");
  const txt = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 1500) : undefined);
  const necesitaVertex = ["pieza", "idea", "imagen", "video", "plan", "informe"].includes(accion);
  if (necesitaVertex && !cuentaVertex()) return error(new Error("Configurá Vertex en ⚙ Ajustes: el equipo de redes trabaja con Gemini."), 412);
  try {
    switch (accion) {
      case "pieza": {
        const red = String(b.red ?? "") as RedId;
        if (!REDES.some((r) => r.id === red)) return error(new Error("Elegí una red."));
        return enVivo((avisar) => producir({ red, formato: txt(b.formato), tema: txt(b.tema), marca: txt(b.marca), pedidoPor: "dueño" }, avisar));
      }
      case "idea":
        return enVivo((avisar) => producirIdea(String(b.id ?? ""), avisar));
      case "imagen":
      case "video":
        await medioDePieza(String(b.id ?? ""), accion);
        break;
      case "plan":
        await planSemanal();
        break;
      case "informe":
        await informeSemanal();
        break;
      case "metrica":
        anotarMetrica({ red: String(b.red ?? "") as RedId, fecha: String(b.fecha ?? ""), seguidores: Number(b.seguidores), alcance: b.alcance as number, interacciones: b.interacciones as number });
        break;
      case "marca":
        guardarMarca({ cuentas: b.cuentas as Record<RedId, { url?: string; nota?: string }> });
        break;
      default:
        return error(new Error("Acción desconocida."));
    }
    return NextResponse.json(estado());
  } catch (e) {
    return error(e, 500);
  }
}

export async function PATCH(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { id?: string; cambios?: Parameters<typeof actualizarPieza>[1] };
  try {
    actualizarPieza(String(b.id ?? ""), b.cambios ?? {});
    return NextResponse.json(estado());
  } catch (e) {
    return error(e);
  }
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  borrarPieza(id);
  return NextResponse.json(estado());
}
