import { NextResponse } from "next/server";
import { anotarFallo, bloqueada, claveCorrecta, COOKIE, crearSesion, DURACION_S, hayClave, ipDe, limpiarFallos } from "@/lib/acceso";

/** Entrar: valida la contraseña y deja la cookie de sesión. */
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
  try {
    clave = String(((await req.json()) as { clave?: unknown }).clave ?? "");
  } catch {}
  if (!claveCorrecta(clave)) {
    anotarFallo(ip);
    return NextResponse.json({ error: "Contraseña incorrecta." }, { status: 401 });
  }
  limpiarFallos(ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, crearSesion()!, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DURACION_S,
  });
  return res;
}

/** Salir: borra la cookie. */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, "", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 0 });
  return res;
}
