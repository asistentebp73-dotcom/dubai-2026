import crypto from "crypto";
import fs from "fs";
import path from "path";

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

export function sesionValida(valor: string | undefined): boolean {
  if (!valor) return false;
  const a = leer();
  if (!a) return false;
  const [vence, firma] = valor.split(".");
  if (!vence || !firma || !/^\d+$/.test(vence)) return false;
  if (Number(vence) < Date.now() / 1000) return false;
  const esperada = Buffer.from(firmar(vence, a.secreto));
  const dada = Buffer.from(firma);
  return esperada.length === dada.length && crypto.timingSafeEqual(esperada, dada);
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

/** Segundos que le faltan a esa IP para poder volver a intentar (0 si puede). */
export function bloqueada(ip: string): number {
  alDia();
  const f = fallos.get(ip);
  if (!f || f.n < MAX_FALLOS) return 0;
  const resta = f.hasta - Date.now();
  if (resta <= 0) {
    fallos.delete(ip);
    return 0;
  }
  return Math.ceil(resta / 1000);
}

export function anotarFallo(ip: string) {
  alDia();
  const f = fallos.get(ip) ?? { n: 0, hasta: 0 };
  f.n += 1;
  if (f.n >= MAX_FALLOS) f.hasta = Date.now() + BLOQUEO_MS;
  fallos.set(ip, f);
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
