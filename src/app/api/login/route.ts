import { NextResponse } from "next/server";
import { anotarFallo, bloqueada, claveCorrecta, COOKIE, crearSesion, crearSesionMiembro, DURACION_S, hayClave, ipDe, limpiarFallos, quienPide } from "@/lib/acceso";
import { registrar } from "@/lib/registro";
import { claveDeMiembroCorrecta } from "@/lib/miembros";

/** Entrar: sin usuario, el dueño con su contraseña; con usuario, un miembro. Deja la cookie de sesión. */
export async function POST(req: Request) {
  if (!hayClave()) {
    return NextResponse.json({ error: "Todavía no hay contraseña. Creala en la computadora del servidor con: npm run clave" }, { status: 503 });
  }
  const ip = ipDe(req);
  const espera = bloqueada(ip);
  if (espera) {
    return NextResponse.json({ error: `Demasiados intentos. Probá de nuevo en ${Math.ceil(espera / 60)} min.` }, { status: 429 });
  }
  let clave = "";
  let usuario = "";
  try {
    const b = (await req.json()) as { clave?: unknown; usuario?: unknown };
    clave = String(b.clave ?? "");
    usuario = String(b.usuario ?? "").trim().toLowerCase();
  } catch {}
  const ok = usuario ? claveDeMiembroCorrecta(usuario, clave) : claveCorrecta(clave);
  if (!ok) {
    anotarFallo(ip, usuario || "dueño");
    return NextResponse.json({ error: usuario ? "Usuario o contraseña incorrectos." : "Contraseña incorrecta." }, { status: 401 });
  }
  limpiarFallos(ip);
  registrar("entrada", usuario || "dueño", ip);
  const sesion = usuario ? crearSesionMiembro(usuario) : crearSesion();
  if (!sesion) return NextResponse.json({ error: "No se pudo abrir la sesión." }, { status: 500 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, sesion, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DURACION_S,
  });
  return res;
}

/** Salir: borra la cookie. */
export async function DELETE(req: Request) {
  const q = quienPide(req);
  if (q) registrar("salida", q.rol === "miembro" ? q.usuario : "dueño", ipDe(req));
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, "", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 0 });
  return res;
}
