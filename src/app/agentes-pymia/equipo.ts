/**
 * El equipo de PYMIA.LAT: quién es quién, dónde trabaja y con qué lámina se
 * dibuja. Lo comparten la torre (cliente) y el chat (servidor).
 *
 * Quién es quién sale del catálogo (src/data/catalogo-pymia.json); aquí solo se
 * decide dónde trabaja cada uno en la torre y con qué lámina se dibuja.
 */
import { AGENTES_CATALOGO, nombreArea } from "@/lib/catalogo";

export type ZoneKey = "terrace" | "solarium" | "despacho" | "consejo" | "studio" | "servers" | "meeting" | "lobby" | "salon";
// Fracciones de public/pymia/torre-real.webp (cinco plantas, de arriba abajo).
export const ZONES: Record<ZoneKey, { floor: number; from: number; to: number }> = {
  terrace:     { floor: 0, from: 0.06,  to: 0.44 },  // Personas: oficina de RR. HH. (izquierda)
  solarium:    { floor: 0, from: 0.53,  to: 0.95 },  // Personas: sala de capacitación (derecha)
  despacho:    { floor: 1, from: 0.05,  to: 0.47 },  // Dirección: despacho del CEO
  consejo:     { floor: 1, from: 0.52,  to: 0.95 },  // Legal y cumplimiento: sala de directorio
  studio:      { floor: 2, from: 0.08,  to: 0.92 },  // Comercial: estudio
  servers:     { floor: 3, from: 0.05,  to: 0.47 },  // Datos y tecnología: sala de servidores
  meeting:     { floor: 3, from: 0.53,  to: 0.95 },  // Operaciones: sala de reuniones
  lobby:       { floor: 4, from: 0.3,   to: 0.62 },  // recepción y sillones
  salon:       { floor: 4, from: 0.45,  to: 0.95 },  // Finanzas: sillones y café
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
  /** Línea de pies propia (fracción del alto de la torre), si no es la de su planta. */
  pies?: number;
  hue?: number;
  /** Oculto: no aparece en la torre, ni en Ajustes, ni responde en el chat. */
  oculto?: boolean;
}

// Mismo orden que agentes.json de AgentesIA: de él sale el giro de tono que
// separa a dos agentes con la misma lámina.
// Plantilla completa, también la oculta (se conserva para poder recuperarla).
// Para mostrar a alguien, quita su `oculto: true`.
export const PLANTILLA: Tenant[] = [
  { id: "nico",     name: "Nico",     status: "Marketing",    palette: 4, zone: "studio", seat: 0.3503, oculto: true },
  { id: "marco",    name: "Marco",    status: "Marketing",    palette: 0, zone: "studio", oculto: true },
  { id: "sofia",    name: "Sofía",    status: "Marketing",    palette: 1, zone: "studio", seat: 0.4266, oculto: true },
  { id: "alfonso",  name: "Alfonso",  status: "Contenidos",   palette: 3, zone: "studio", seat: 0.5792, oculto: true },
  { id: "paty",     name: "Paty",     status: "Creativo",     palette: 5, zone: "solarium", oculto: true },
  { id: "vera",     name: "Vera",     status: "Creativo",     palette: 2, zone: "terrace", oculto: true },
  { id: "anita",    name: "Anita",    status: "Dirección",    palette: 3, zone: "meeting", oculto: true },
  { id: "bruno",    name: "Bruno",    status: "Contenidos",   palette: 0, zone: "studio", seat: 0.6555, oculto: true },
  { id: "lucia",    name: "Lucía",    status: "Legal",        palette: 1, zone: "meeting", oculto: true },
  { id: "cristina", name: "Cristina", status: "En recepción", area: "Recepción", palette: 4, zone: "lobby", seat: 0.535, front: true, oculto: true },
  { id: "diego",    name: "Diego",    status: "Ventas",       palette: 2, zone: "lobby", oculto: true },
  { id: "mateo",    name: "Mateo",    status: "Ventas",       palette: 5, zone: "terrace", oculto: true },
  { id: "isaac",    name: "Isaac",    status: "Procesos",     palette: 0, zone: "servers", oculto: true },
  { id: "camila",   name: "Camila",   status: "Marketing",    palette: 1, zone: "studio", oculto: true },
  { id: "scarlett", name: "Scarlett", status: "Marketing",    palette: 2, zone: "studio", seat: 0.5029, oculto: true },
];

// ─── Los agentes del catálogo en la torre ──────────────────────────────────────
// Cada área en su piso: Personas arriba; Dirección y Legal en el piso
// ejecutivo; Comercial en el estudio; Datos y tecnología en los servidores;
// Operaciones en la sala de reuniones; recepción, diagnóstico y Finanzas abajo.
type Lugar = Pick<Tenant, "palette" | "zone" | "seat" | "front" | "pies">;
const LUGAR: Record<string, Lugar> = {
  diana:    { palette: 4, zone: "lobby", seat: 0.21, front: true, pies: 0.9613 },  // detrás del mostrador de recepción
  minerva:  { palette: 1, zone: "lobby" },
  orion:    { palette: 0, zone: "despacho", seat: 0.25, front: true },
  dedalo:   { palette: 3, zone: "despacho" },
  pluto:    { palette: 2, zone: "salon" },
  atlas:    { palette: 5, zone: "salon" },
  clio:     { palette: 1, zone: "salon" },
  midas:    { palette: 3, zone: "salon" },
  venus:    { palette: 5, zone: "studio", seat: 0.242 },
  athena:   { palette: 1, zone: "studio", seat: 0.348 },
  helios:   { palette: 2, zone: "studio", seat: 0.464 },
  apollo:   { palette: 0, zone: "studio", seat: 0.574 },
  kronos:   { palette: 4, zone: "meeting" },
  demeter:  { palette: 2, zone: "meeting" },
  odiseo:   { palette: 3, zone: "meeting" },
  hestia:   { palette: 5, zone: "terrace" },
  quiron:   { palette: 0, zone: "solarium" },
  temis:    { palette: 1, zone: "consejo" },
  hefesto:  { palette: 4, zone: "consejo" },
  prova:    { palette: 2, zone: "consejo" },
  prometeo: { palette: 5, zone: "consejo" },
  lumina:   { palette: 3, zone: "servers" },
  nexus:    { palette: 4, zone: "servers" },
};

for (const a of AGENTES_CATALOGO) {
  const lugar = LUGAR[a.id];
  if (!lugar) throw new Error(`Falta el lugar en la torre de ${a.nombre}.`);
  PLANTILLA.push({ id: a.id, name: a.nombre, status: a.cargo, area: nombreArea(a.area), ...lugar });
}

(() => {
  const seen = new Map<number, number>();
  for (const t of PLANTILLA) {
    const rep = seen.get(t.palette) ?? 0;
    seen.set(t.palette, rep + 1);
    t.hue = rep === 0 ? 0 : (rep * 97 + t.palette * 53 + 40) % 360;
  }
})();

/** El equipo visible: la plantilla sin los ocultos. */
export const TEAM: Tenant[] = PLANTILLA.filter((t) => !t.oculto);

export function areaDe(t: Tenant): string {
  return t.area ?? t.status;
}

export function buscarAgente(id: string): Tenant | undefined {
  return TEAM.find((t) => t.id === id);
}
