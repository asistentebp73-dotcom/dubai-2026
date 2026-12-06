import datos from "@/data/catalogo-pymia.json";

/**
 * El catálogo de Pymia.Lat (src/data/catalogo-pymia.json): la fuente única de los
 * agentes que publica la empresa. La web usa el mismo archivo, así que nombres,
 * áreas, problemas y la cifra de 21 salen solo de ahí.
 */

export interface AgenteCatalogo {
  id: string;
  nombre: string;
  cargo: string;
  que_hace: string;
  /** Solo los expertos: el área y el problema de la pyme que resuelven. */
  area?: string;
  problema?: string;
}

export interface EquipoCatalogo {
  id: string;
  problema: string;
  lider: string;
  expertos: string[];
  nota?: string;
}

export const CATALOGO = datos as {
  version: string;
  total_expertos: number;
  areas: { id: string; nombre: string }[];
  puerta: AgenteCatalogo[];
  expertos: AgenteCatalogo[];
  equipos: EquipoCatalogo[];
  servicios: { id: string; nombre: string; precio_usd: number; duracion?: string; quien: string }[];
};

/** La puerta de entrada (DIANA, MINERVA) y los 21 expertos, en ese orden. */
export const AGENTES_CATALOGO: AgenteCatalogo[] = [...CATALOGO.puerta, ...CATALOGO.expertos];

export function agenteCatalogo(id: string): AgenteCatalogo | undefined {
  return AGENTES_CATALOGO.find((a) => a.id === id);
}

export function nombreArea(id?: string): string {
  return CATALOGO.areas.find((a) => a.id === id)?.nombre ?? "Recepción";
}

export function esPuerta(id: string): boolean {
  return CATALOGO.puerta.some((a) => a.id === id);
}

/** "a cargo de costos y precios": cómo se presenta el agente, sin marcar género. */
export function rolDe(a: AgenteCatalogo): string {
  return `a cargo de ${a.cargo.charAt(0).toLowerCase()}${a.cargo.slice(1)}`;
}

if (CATALOGO.expertos.length !== CATALOGO.total_expertos) {
  throw new Error(`El catálogo dice ${CATALOGO.total_expertos} expertos pero lista ${CATALOGO.expertos.length}.`);
}
