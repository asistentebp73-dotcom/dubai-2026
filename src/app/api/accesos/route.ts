import { NextResponse } from "next/server";
import { quienPide } from "@/lib/acceso";
import { ultimos } from "@/lib/registro";

/** Los últimos eventos del registro de accesos (solo el dueño). */
export async function GET(req: Request) {
  if (quienPide(req)?.rol !== "dueno") return NextResponse.json({ error: "Solo el dueño." }, { status: 403 });
  return NextResponse.json({ items: ultimos(50) });
}
