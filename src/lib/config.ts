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
  /** Agente de ElevenLabs (agent_…) asignado a cada agente de la oficina, por id. */
  agentesVoz?: Record<string, string>;
}

type CampoTexto = Exclude<keyof Config, "agentesVoz">;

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

/** Asigna (o quita, con "") el agente de ElevenLabs de un agente de la oficina. */
export function asignarAgenteVoz(agenteId: string, elevenAgentId: string): Config {
  const c = leerConfig();
  const mapa = { ...(c.agentesVoz ?? {}) };
  const limpio = elevenAgentId.trim();
  if (limpio) mapa[agenteId] = limpio;
  else delete mapa[agenteId];
  const nueva = { ...c, agentesVoz: mapa };
  escribir(nueva);
  return nueva;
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
    // Los ID de agente de ElevenLabs no son secretos: sin la llave no sirven de nada.
    agentesVoz: c.agentesVoz ?? {},
  };
}
