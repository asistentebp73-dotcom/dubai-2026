import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, sesionValida } from "@/lib/acceso";

/**
 * Toda la oficina pide sesión: sin ella, las páginas llevan a /login y la API
 * responde 401. Solo quedan abiertos el login y lo que necesita para verse.
 */
const ABIERTO = ["/login", "/api/login", "/pymia/dubai-skyline.webp", "/favicon.ico"];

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

  if (ABIERTO.includes(pathname)) return NextResponse.next();
  if (sesionValida(req.cookies.get(COOKIE)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Iniciá sesión" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname === "/" ? "" : `?siguiente=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Todo menos los archivos internos de Next.
  matcher: ["/((?!_next/static|_next/image).*)"],
};
