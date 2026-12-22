import crypto from "crypto";
import fs from "fs";
import path from "path";
import { miembro } from "@/lib/miembros";
import { escalar } from "@/lib/bandeja";
import { registrar } from "@/lib/registro";

/**
 * Acceso a la oficina: una contraseña del dueño y una sesión firmada en una
 * cookie. La contraseña se guarda como hash scrypt en .data/acceso.json (fuera
 * de git, permisos 600), junto con el secreto que firma las sesiones; cambiar
 * la contraseña cambia el secreto y cierra todas las sesiones abiertas.
 *
 * La contraseña se crea por consola (npm run clave), nunca desde la web: así
 * nadie que llegue primero a la página publicada puede ponerla.
 */

export const COOKIE = "pymia_sesion";
export const DURACION_S = 30 * 24 * 60 * 60; // 30 días

interface Acceso {
  sal: string;
  hash: string;
  secreto: string;
}

const FILE = path.join(process.cwd(), ".data", "acceso.json");
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

function leer(): Acceso | null {
  try {
    const a = JSON.parse(fs.readFileSync(FILE, "utf8")) as Acceso;
    return a.sal && a.hash && a.secreto ? a : null;
  } catch {
    return null;
  }
}

/** Un secreto propio del servidor (para hashes que no deben poder revertirse). */
export function secretoServidor(): string {
  return leer()?.secreto ?? "";
}

export function hayClave(): boolean {
  return leer() !== null;
}

function derivar(clave: string, sal: string): Buffer {
  return crypto.scryptSync(clave.normalize("NFKC"), sal, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
}

/** Guarda una contraseña nueva (y un secreto nuevo, que cierra las sesiones abiertas). */
export function guardarClave(clave: string) {
  const sal = crypto.randomBytes(16).toString("hex");
  const a: Acceso = { sal, hash: derivar(clave, sal).toString("hex"), secreto: crypto.randomBytes(32).toString("hex") };
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(a, null, 2), { encoding: "utf8", mode: 0o600 });
}

export function claveCorrecta(clave: string): boolean {
  const a = leer();
  if (typeof clave === "string") clave = clave.trim(); // igual que npm run clave
  if (!a || typeof clave !== "string" || !clave || clave.length > 200) return false;
  const esperado = Buffer.from(a.hash, "hex");
  const dado = derivar(clave, a.sal);
  return esperado.length === dado.length && crypto.timingSafeEqual(esperado, dado);
}

function firmar(datos: string, secreto: string): string {
  return crypto.createHmac("sha256", secreto).update(datos).digest("base64url");
}

/** Valor de la cookie de sesión: vencimiento + firma. */
export function crearSesion(): string | null {
  const a = leer();
  if (!a) return null;
  const vence = String(Math.floor(Date.now() / 1000) + DURACION_S);
  return `${vence}.${firmar(vence, a.secreto)}`;
}

/**
 * Sesión de un miembro: "m.usuario.vence.firma". La firma incluye la sal de su
 * contraseña: cambiarla, o cambiar la del dueño, cierra sus sesiones.
 */
export function crearSesionMiembro(usuario: string): string | null {
  const a = leer();
  const m = miembro(usuario);
  if (!a || !m) return null;
  const vence = String(Math.floor(Date.now() / 1000) + DURACION_S);
  const datos = `m.${usuario}.${vence}`;
  return `${datos}.${firmar(`${datos}.${m.sal}`, a.secreto)}`;
}

export type Quien = { rol: "dueno" } | { rol: "miembro"; usuario: string; nombre: string };

function igual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Quién tiene esta cookie de sesión: el dueño, un miembro activo o nadie. */
export function quienEs(valor: string | undefined): Quien | null {
  if (!valor) return null;
  const a = leer();
  if (!a) return null;
  const partes = valor.split(".");
  if (partes.length === 2) {
    const [vence, firma] = partes;
    if (!/^\d+$/.test(vence) || Number(vence) < Date.now() / 1000) return null;
    return igual(firmar(vence, a.secreto), firma) ? { rol: "dueno" } : null;
  }
  if (partes.length === 4 && partes[0] === "m") {
    const [, usuario, vence, firma] = partes;
    if (!/^\d+$/.test(vence) || Number(vence) < Date.now() / 1000) return null;
    const m = miembro(usuario);
    if (!m || !m.activo) return null;
    return igual(firmar(`m.${usuario}.${vence}.${m.sal}`, a.secreto), firma) ? { rol: "miembro", usuario, nombre: m.nombre } : null;
  }
  return null;
}

/** Solo la sesión del dueño. */
export function sesionValida(valor: string | undefined): boolean {
  return quienEs(valor)?.rol === "dueno";
}

/** Quién hace este pedido, leyendo la cookie de sesión. */
export function quienPide(req: Request): Quien | null {
  const cookie = req.headers.get("cookie") ?? "";
  const valor = cookie
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  return quienEs(valor ? decodeURIComponent(valor) : undefined);
}

// ─── Freno a la fuerza bruta ───────────────────────────────────────────────────
// 5 intentos fallidos desde la misma IP la bloquean 15 minutos. Vive en memoria:
// se reinicia con el servidor, lo justo para un solo dueño.
const MAX_FALLOS = 5;
const BLOQUEO_MS = 15 * 60 * 1000;
const fallos = new Map<string, { n: number; hasta: number }>();
// Una contraseña nueva destraba todo: los fallos son de la anterior.
let secretoVisto: string | undefined;
function alDia() {
  const s = leer()?.secreto;
  if (s !== secretoVisto) {
    fallos.clear();
    secretoVisto = s;
  }
}

// Freno general: muchos fallos en una hora, sumando todas las IP (un ataque
// repartido), cierran el login 15 minutos para todos y avisan al dueño.
const MAX_FALLOS_HORA = 30;
const HORA_MS = 60 * 60 * 1000;
let fallosRecientes: number[] = [];
let cerradoHasta = 0;
const MAX_IPS = 5000;

/** Segundos que le faltan a esa IP para poder volver a intentar (0 si puede). */
export function bloqueada(ip: string): number {
  alDia();
  const general = cerradoHasta - Date.now();
  if (general > 0) return Math.ceil(general / 1000);
  const f = fallos.get(ip);
  if (!f || f.n < MAX_FALLOS) return 0;
  const resta = f.hasta - Date.now();
  if (resta <= 0) {
    fallos.delete(ip);
    return 0;
  }
  return Math.ceil(resta / 1000);
}

export function anotarFallo(ip: string, quien = "dueño") {
  alDia();
  const ahora = Date.now();
  // Que la lista de IP no crezca sin fin: se olvidan las que ya cumplieron su bloqueo.
  if (fallos.size > MAX_IPS) for (const [k, v] of fallos) if (v.hasta < ahora) fallos.delete(k);
  const f = fallos.get(ip) ?? { n: 0, hasta: 0 };
  f.n += 1;
  if (f.n >= MAX_FALLOS) f.hasta = ahora + BLOQUEO_MS;
  fallos.set(ip, f);
  registrar(f.n === MAX_FALLOS ? "bloqueo" : "fallo", quien, ip);

  fallosRecientes = [...fallosRecientes.filter((t) => ahora - t < HORA_MS), ahora];
  if (fallosRecientes.length >= MAX_FALLOS_HORA && cerradoHasta < ahora) {
    cerradoHasta = ahora + BLOQUEO_MS;
    fallosRecientes = [];
    registrar("bloqueo-general", "—", ip, `${MAX_FALLOS_HORA} fallos en una hora`);
    try {
      escalar({
        de: "seguridad",
        asunto: "Muchos intentos fallidos de entrar a la oficina",
        detalle: `Hubo ${MAX_FALLOS_HORA} contraseñas equivocadas en menos de una hora, desde varias IP. El login quedó cerrado 15 minutos para todos. Mirá ⚙ Ajustes → Registro de accesos.`,
        pide: "Revisar el registro. Si no fuiste vos ni un miembro, considerá cambiar tu contraseña (npm run clave en el servidor).",
        prioridad: "urgente",
      });
    } catch {}
  }
}

export function limpiarFallos(ip: string) {
  fallos.delete(ip);
}

export function ipDe(req: Request): string {
  // Sin un proxy delante (nginx/FastPanel), cualquiera puede inventar estos
  // encabezados y estrenar una "IP" en cada intento: se ignoran y todos los
  // intentos cuentan juntos (5 cada 15 minutos en total). Detrás de nginx,
  // poné DETRAS_DE_PROXY=1: x-real-ip lo pone nginx, y en x-forwarded-for
  // solo el último valor es de fiar.
  if (process.env.DETRAS_DE_PROXY !== "1") return "directo";
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const cadena = req.headers.get("x-forwarded-for")?.split(",").map((s) => s.trim()).filter(Boolean);
  return cadena?.at(-1) || "local";
}
