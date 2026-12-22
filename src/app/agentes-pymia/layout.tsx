import { cookies } from "next/headers";
import { COOKIE, quienEs } from "@/lib/acceso";
import { AgentDataProvider } from "./AgentDataContext";

/** Las sesiones en vivo de Claude Code son cosa del dueño: un miembro no las escucha. */
export default async function AgentesPymiaLayout({ children }: { children: React.ReactNode }) {
  const dueno = quienEs((await cookies()).get(COOKIE)?.value)?.rol === "dueno";
  return <AgentDataProvider vivo={dueno}>{children}</AgentDataProvider>;
}
