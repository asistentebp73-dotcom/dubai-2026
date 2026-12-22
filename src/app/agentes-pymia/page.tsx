import { cookies } from "next/headers";
import { COOKIE, quienEs } from "@/lib/acceso";
import { TowerCanvas } from "./TowerCanvas";

export const dynamic = "force-dynamic";

/** La oficina: el dueño ve todo; un miembro, la torre y los expertos (el proxy ya pidió sesión). */
export default async function AgentesPymiaPage() {
  const quien = quienEs((await cookies()).get(COOKIE)?.value);
  return <TowerCanvas modo={quien?.rol === "dueno" ? "dueno" : "miembro"} />;
}
