/**
 * El equipo de INTREBU HQ: quién es quién, dónde trabaja y con qué lámina se
 * dibuja. Lo comparten la torre (cliente) y el chat (servidor).
 */

export type ZoneKey = "terrace" | "solarium" | "studio" | "servers" | "meeting" | "lobby";
export const ZONES: Record<ZoneKey, { floor: number; from: number; to: number }> = {
  terrace:     { floor: 0, from: 0.262, to: 0.375 },
  solarium:    { floor: 0, from: 0.645, to: 0.79 },
  studio:      { floor: 2, from: 0.336, to: 0.695 },
  servers:     { floor: 3, from: 0.285, to: 0.545 },
  meeting:     { floor: 3, from: 0.635, to: 0.78 },
  lobby:       { floor: 4, from: 0.29,  to: 0.8 },
};

// ─── Plantilla ─────────────────────────────────────────────────────────────────
// `seat`: se queda en esa x tecleando (de espaldas al monitor, o de frente si `front`).
// Sin `seat`: pasea por su zona.
export interface Tenant {
  /** Departamento (para el chat); si falta, `status`. */
  area?: string;
  id: string;
  name: string;
  status: string;
  palette: number;
  zone: ZoneKey;
  seat?: number;
  front?: boolean;
  hue?: number;
}

// Mismo orden que agentes.json de AgentesIA: de él sale el giro de tono que
// separa a dos agentes con la misma lámina.
export const TEAM: Tenant[] = [
  { id: "nico",     name: "Nico",     status: "Marketing",    palette: 4, zone: "studio", seat: 0.3503 },
  { id: "marco",    name: "Marco",    status: "Marketing",    palette: 0, zone: "studio" },
  { id: "sofia",    name: "Sofía",    status: "Marketing",    palette: 1, zone: "studio", seat: 0.4266 },
  { id: "alfonso",  name: "Alfonso",  status: "Contenidos",   palette: 3, zone: "studio", seat: 0.5792 },
  { id: "paty",     name: "Paty",     status: "Creativo",     palette: 5, zone: "solarium" },
  { id: "vera",     name: "Vera",     status: "Creativo",     palette: 2, zone: "terrace" },
  { id: "anita",    name: "Anita",    status: "Dirección",    palette: 3, zone: "meeting" },
  { id: "bruno",    name: "Bruno",    status: "Contenidos",   palette: 0, zone: "studio", seat: 0.6555 },
  { id: "lucia",    name: "Lucía",    status: "Legal",        palette: 1, zone: "meeting" },
  { id: "cristina", name: "Cristina", status: "En recepción", area: "Recepción", palette: 4, zone: "lobby", seat: 0.535, front: true },
  { id: "diego",    name: "Diego",    status: "Ventas",       palette: 2, zone: "lobby" },
  { id: "mateo",    name: "Mateo",    status: "Ventas",       palette: 5, zone: "terrace" },
  { id: "isaac",    name: "Isaac",    status: "Procesos",     palette: 0, zone: "servers" },
  { id: "camila",   name: "Camila",   status: "Marketing",    palette: 1, zone: "studio" },
  { id: "scarlett", name: "Scarlett", status: "Marketing",    palette: 2, zone: "studio", seat: 0.5029 },
];

(() => {
  const seen = new Map<number, number>();
  for (const t of TEAM) {
    const rep = seen.get(t.palette) ?? 0;
    seen.set(t.palette, rep + 1);
    t.hue = rep === 0 ? 0 : (rep * 97 + t.palette * 53 + 40) % 360;
  }
})();

export function areaDe(t: Tenant): string {
  return t.area ?? t.status;
}

export function buscarAgente(id: string): Tenant | undefined {
  return TEAM.find((t) => t.id === id);
}
