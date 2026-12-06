// Crea o cambia la contraseña de la oficina: npm run clave
//
// Pide la contraseña dos veces (sin mostrarla) y guarda su hash scrypt en
// .data/acceso.json, con un secreto nuevo que cierra las sesiones abiertas.
// Mismo formato que src/lib/acceso.ts.
//
// Sin teclado (por ejemplo en un servidor por SSH con un script), se puede
// pasar por la variable OFICINA_CLAVE: OFICINA_CLAVE='…' npm run clave
import crypto from "crypto";
import fs from "fs";
import path from "path";
import readline from "readline";

const MIN = 10;
const FILE = path.join(process.cwd(), ".data", "acceso.json");

function preguntarOculto(texto) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => {
      // Muestra la pregunta, pero no lo que se escribe.
      if (s.includes(texto)) rl.output.write(s);
      else if (s.includes("\n") || s.includes("\r")) rl.output.write("\n");
    };
    rl.question(texto, (r) => {
      rl.close();
      resolve(r);
    });
  });
}

let clave = process.env.OFICINA_CLAVE;
if (!clave) {
  if (!process.stdin.isTTY) {
    console.error("Corré este comando en una terminal, o pasá la contraseña en OFICINA_CLAVE.");
    process.exit(1);
  }
  clave = await preguntarOculto("Contraseña nueva: ");
  const otra = await preguntarOculto("Repetila: ");
  if (clave !== otra) {
    console.error("No coinciden. No se cambió nada.");
    process.exit(1);
  }
}
if (clave.length < MIN) {
  console.error(`Tiene que tener al menos ${MIN} caracteres. No se cambió nada.`);
  process.exit(1);
}

const sal = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(clave.normalize("NFKC"), sal, 64, { N: 16384, r: 8, p: 1 }).toString("hex");
const secreto = crypto.randomBytes(32).toString("hex");
fs.mkdirSync(path.dirname(FILE), { recursive: true });
fs.writeFileSync(FILE, JSON.stringify({ sal, hash, secreto }, null, 2), { encoding: "utf8", mode: 0o600 });
console.log("Listo: contraseña guardada. Las sesiones abiertas se cerraron.");
