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
  /** Quién piensa por los agentes: "vertex" (Claude en Vertex) o "anthropic" (llave de Claude). */
  cerebro?: string;
  /** Agente de ElevenLabs (agent_…) asignado a cada agente de la oficina, por id. */
  agentesVoz?: Record<string, string>;
  /** Voz de ElevenLabs con la que 🔊 lee las respuestas de cada agente, por id. */
  vocesAgente?: Record<string, string>;
}

type Mapa = "agentesVoz" | "vocesAgente";
type CampoTexto = Exclude<keyof Config, Mapa>;

export const MODELO_POR_DEFECTO = "claude-opus-5-5";
export const MODELOS = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-fable-5-2"];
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
    cerebro: c.cerebro ?? (c.vertexKeyFile ? "vertex" : "anthropic"),
    // Los ID de agente de ElevenLabs no son secretos: sin la llave no sirven de nada.
    agentesVoz: c.agentesVoz ?? {},
    vocesAgente: c.vocesAgente ?? {},
  };
}
