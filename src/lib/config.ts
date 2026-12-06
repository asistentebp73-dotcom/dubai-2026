import fs from "fs";
import path from "path";

/**
 * Llaves de API de la oficina, guardadas en .data/config.json (fuera de git,
 * permisos 600). Solo el servidor las lee: al navegador nunca vuelven enteras.
 */
export interface Config {
  anthropicKey?: string;
  anthropicModel?: string;
  elevenKey?: string;
  elevenVoz?: string;
  composioKey?: string;
  /** Ruta de la cuenta de servicio de Google Cloud (JSON) para Vertex AI. */
  vertexKeyFile?: string;
  /** Región de Claude en Vertex (por defecto "global"). */
  vertexRegion?: string;
  /** Quién piensa por los agentes: "gemini" (Gemini en Vertex), "vertex" (Claude en Vertex) o "anthropic" (llave de Claude). */
  cerebro?: string;
  /** Modelo de Gemini cuando el cerebro es "gemini". */
  geminiModel?: string;
  /** Tope de uso por día (0 = sin tope). */
  limites?: Limites;
  /** Agente de ElevenLabs (agent_…) asignado a cada agente de la oficina, por id. */
  agentesVoz?: Record<string, string>;
  /** Voz de ElevenLabs con la que 🔊 lee las respuestas de cada agente, por id. */
  vocesAgente?: Record<string, string>;
}

export interface Limites {
  mensajes: number;
  imagenes: number;
  videos: number;
}

type Mapa = "agentesVoz" | "vocesAgente";
type CampoTexto = Exclude<keyof Config, Mapa | "limites">;

export const MODELO_POR_DEFECTO = "claude-opus-5-5";
export const MODELOS = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-fable-5-2"];
export const GEMINI_POR_DEFECTO = "gemini-3.8-flash";
export const MODELOS_GEMINI = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-4-hydrogen"];
export const CEREBROS = ["gemini", "vertex", "anthropic"];
/** Tope diario de fábrica: alcanza para probar sin sorpresas en la factura. */
export const LIMITES_POR_DEFECTO: Limites = { mensajes: 60, imagenes: 10, videos: 1 };
export const VOZ_POR_DEFECTO = "21m00Tcm4TlvDq8ikWAM"; // voz de ejemplo de ElevenLabs

const DIR = path.join(process.cwd(), ".data");
const FILE = path.join(DIR, "config.json");

export function leerConfig(): Config {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8")) as Config;
  } catch {
    return {};
  }
}

function escribir(c: Config) {
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(c, null, 2), { encoding: "utf8", mode: 0o600 });
}

export function guardarConfig(cambios: Partial<Record<CampoTexto, string>>): Config {
  const actual = leerConfig();
  const nueva: Config = { ...actual };
  for (const [k, v] of Object.entries(cambios) as [CampoTexto, string | undefined][]) {
    if (v === undefined) continue;
    const limpio = v.trim();
    if (limpio) nueva[k] = limpio;
    else delete nueva[k];
  }
  escribir(nueva);
  return nueva;
}

/** Guarda (o quita, con "") un valor por agente en uno de los mapas de la configuración. */
function asignarEnMapa(campo: Mapa, agenteId: string, valor: string): Config {
  const c = leerConfig();
  const mapa = { ...(c[campo] ?? {}) };
  const limpio = valor.trim();
  if (limpio) mapa[agenteId] = limpio;
  else delete mapa[agenteId];
  const nueva = { ...c, [campo]: mapa };
  escribir(nueva);
  return nueva;
}

/** El agente de ElevenLabs (agent_…) con el que se habla en vivo. */
export function asignarAgenteVoz(agenteId: string, elevenAgentId: string): Config {
  return asignarEnMapa("agentesVoz", agenteId, elevenAgentId);
}

/** La voz con la que 🔊 lee sus respuestas. */
export function asignarVozAgente(agenteId: string, voiceId: string): Config {
  return asignarEnMapa("vocesAgente", agenteId, voiceId);
}

export function limitesDe(c: Config = leerConfig()): Limites {
  return { ...LIMITES_POR_DEFECTO, ...(c.limites ?? {}) };
}

/** Guarda los topes diarios (enteros de 0 a 10.000; 0 = sin tope). */
export function guardarLimites(l: Partial<Limites>): Config {
  const c = leerConfig();
  const actual = limitesDe(c);
  for (const k of ["mensajes", "imagenes", "videos"] as const) {
    const v = l[k];
    if (typeof v === "number" && Number.isFinite(v)) actual[k] = Math.min(10_000, Math.max(0, Math.round(v)));
  }
  const nueva = { ...c, limites: actual };
  escribir(nueva);
  return nueva;
}

/** Quién piensa: lo elegido en Ajustes; si no hay nada elegido, Gemini cuando hay Vertex. */
export function cerebroDe(c: Config = leerConfig()): string {
  if (c.cerebro && CEREBROS.includes(c.cerebro)) return c.cerebro;
  return c.vertexKeyFile ? "gemini" : "anthropic";
}

/** "sk-ant-…abcd": lo justo para reconocer cuál está puesta. */
export function enmascarar(llave?: string): string | null {
  if (!llave) return null;
  return llave.length <= 8 ? "••••" : `${llave.slice(0, 6)}…${llave.slice(-4)}`;
}

export function estadoPublico() {
  const c = leerConfig();
  return {
    anthropic: { llave: enmascarar(c.anthropicKey), modelo: c.anthropicModel ?? MODELO_POR_DEFECTO, modelos: MODELOS },
    eleven: { llave: enmascarar(c.elevenKey), voz: c.elevenVoz ?? "" },
    composio: { llave: enmascarar(c.composioKey) },
    // Solo el nombre del archivo de la cuenta de servicio, no la ruta ni su contenido.
    vertex: { archivo: c.vertexKeyFile ? path.basename(c.vertexKeyFile) : null, region: c.vertexRegion ?? "global" },
    cerebro: cerebroDe(c),
    gemini: { modelo: c.geminiModel ?? GEMINI_POR_DEFECTO, modelos: MODELOS_GEMINI },
    // El modelo que está pensando ahora, para mostrarlo en el chat.
    modeloActivo: cerebroDe(c) === "gemini" ? (c.geminiModel ?? GEMINI_POR_DEFECTO) : (c.anthropicModel ?? MODELO_POR_DEFECTO),
    limites: limitesDe(c),
    // Los ID de agente de ElevenLabs no son secretos: sin la llave no sirven de nada.
    agentesVoz: c.agentesVoz ?? {},
    vocesAgente: c.vocesAgente ?? {},
  };
}
