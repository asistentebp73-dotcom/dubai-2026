import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, quienEs } from "@/lib/acceso";

/**
 * Tres tipos de visita:
 * - el dueño (su contraseña): todo;
 * - un miembro (usuario y contraseña que crea el dueño): la torre y el chat con
 *   los expertos, nada más (ni ajustes, ni bandeja, ni leads, ni home office);
 * - cualquiera, sin sesión: la visita pública (/visita), que solo habla con
 *   DIANA y VENUS por /api/visita/.
 * Toda ruta nueva queda solo para el dueño; abrirla es decisión explícita acá.
 */
const ABIERTO = ["/login", "/api/login", "/visita", "/favicon.ico"];
const ABIERTO_PREFIJO = ["/api/visita/", "/pymia/", "/fonts/"];
/** Lo que puede usar un miembro, además de lo abierto. */
const MIEMBRO = ["/agentes-pymia", "/api/chat", "/api/voz"];
const MIEMBRO_PREFIJO = ["/api/media/"];

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Un POST (u otro cambio) solo vale si viene de la propia oficina.
  if (req.method !== "GET" && req.method !== "HEAD") {
    const origen = req.headers.get("origin");
    let host: string | null = null;
    try {
      host = origen ? new URL(origen).host : null;
    } catch {} // "null" u otro origen que no es una URL: se rechaza
    if (origen && host !== req.headers.get("host")) {
      return NextResponse.json({ error: "Origen no permitido" }, { status: 403 });
    }
    // Sin Origin, el navegador igual avisa si la petición viene de otro sitio.
    if (!origen && req.headers.get("sec-fetch-site") === "cross-site") {
      return NextResponse.json({ error: "Origen no permitido" }, { status: 403 });
    }
  }

  if (ABIERTO.includes(pathname) || ABIERTO_PREFIJO.some((p) => pathname.startsWith(p))) return NextResponse.next();
  const quien = quienEs(req.cookies.get(COOKIE)?.value);
  if (quien?.rol === "dueno") return NextResponse.next();
  if (quien?.rol === "miembro") {
    if (MIEMBRO.includes(pathname) || MIEMBRO_PREFIJO.some((p) => pathname.startsWith(p))) return NextResponse.next();
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Solo el dueño de la oficina puede usar esto." }, { status: 403 });
    const url = req.nextUrl.clone();
    url.pathname = "/agentes-pymia";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Iniciá sesión" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  // Sin sesión, la puerta de entrada es la visita; el resto pide entrar.
  url.pathname = pathname === "/" ? "/visita" : "/login";
  url.search = pathname === "/" ? "" : `?siguiente=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Todo menos los archivos internos de Next.
  matcher: ["/((?!_next/static|_next/image).*)"],
};
