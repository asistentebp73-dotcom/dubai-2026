import { NextResponse } from "next/server";
import { ipDe, quienPide } from "@/lib/acceso";
import { registrar } from "@/lib/registro";
import { activarMiembro, borrarMiembro, cambiarClaveMiembro, crearMiembro, miembros, publico } from "@/lib/miembros";

/** Los miembros de la oficina (solo el dueño): alta, baja, contraseña nueva y borrar. */

const lista = () => NextResponse.json({ items: miembros().map(publico) });

export async function GET(req: Request) {
  if (quienPide(req)?.rol !== "dueno") return NextResponse.json({ error: "Solo el dueño." }, { status: 403 });
  return lista();
}

export async function POST(req: Request) {
  if (quienPide(req)?.rol !== "dueno") return NextResponse.json({ error: "Solo el dueño." }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { accion?: string; usuario?: string; nombre?: string; clave?: string; activo?: boolean };
  const usuario = String(b.usuario ?? "");
  try {
    if (b.accion === "crear") crearMiembro(usuario, String(b.nombre ?? ""), String(b.clave ?? ""));
    else if (b.accion === "clave") cambiarClaveMiembro(usuario, String(b.clave ?? ""));
    else if (b.accion === "activo") activarMiembro(usuario, b.activo !== false);
    else if (b.accion === "borrar") borrarMiembro(usuario);
    else throw new Error("Acción desconocida.");
    const tipo = b.accion === "crear" ? "miembro-alta" : b.accion === "clave" ? "miembro-clave" : b.accion === "borrar" ? "miembro-borrado" : b.activo === false ? "miembro-baja" : "miembro-reactivado";
    registrar(tipo, "dueño", ipDe(req), usuario.trim().toLowerCase());
    return lista();
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se pudo." }, { status: 400 });
  }
}
