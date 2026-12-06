// Crea o cambia la contraseña de la oficina: npm run clave
//
// Pide la contraseña dos veces (muestra un * por letra) y guarda su hash scrypt
// en .data/acceso.json, con un secreto nuevo que cierra las sesiones abiertas y
// destraba los intentos bloqueados. Mismo formato que src/lib/acceso.ts.
//
// Sin teclado (por ejemplo en un servidor por SSH con un script), se puede
// pasar por la variable OFICINA_CLAVE: OFICINA_CLAVE='…' npm run clave
import crypto from "crypto";
import fs from "fs";
import path from "path";

const MIN = 10;
const FILE = path.join(process.cwd(), ".data", "acceso.json");

// Lee una línea sin mostrarla: un * por letra, con retroceso para borrar.
function leerOculto(texto) {
  return new Promise((resolve) => {
    const entrada = process.stdin;
    process.stdout.write(texto);
    entrada.setRawMode(true);
    entrada.setEncoding("utf8");
    entrada.resume();
    let valor = "";
    const alTeclear = (trozo) => {
      for (const c of trozo) {
        if (c === "\r" || c === "\n") {
          entrada.setRawMode(false);
          entrada.pause();
          entrada.removeListener("data", alTeclear);
          process.stdout.write("\n");
          resolve(valor);
          return;
        }
        if (c === "\u0003") {
          // Ctrl+C
          process.stdout.write("\nCancelado. No se cambió nada.\n");
          process.exit(1);
        }
        if (c === "\u0008" || c === "\u007f") {
          if (valor.length) {
            valor = [...valor].slice(0, -1).join("");
            process.stdout.write("\b \b");
          }
          continue;
        }
        if (c < " ") continue; // otras teclas de control
        valor += c;
        process.stdout.write("*");
      }
    };
    entrada.on("data", alTeclear);
  });
}

let clave = process.env.OFICINA_CLAVE;
if (!clave) {
  if (!process.stdin.isTTY) {
    console.error("Corré este comando en una terminal, o pasá la contraseña en OFICINA_CLAVE.");
    process.exit(1);
  }
  clave = await leerOculto("Contraseña nueva: ");
  const otra = await leerOculto("Repetila: ");
  if (clave.trim() !== otra.trim()) {
    console.error("No coinciden. No se cambió nada.");
    process.exit(1);
  }
}
// Sin espacios al principio ni al final: es el error más común al pegar.
clave = clave.trim();
if ([...clave].length < MIN) {
  console.error(`Tiene que tener al menos ${MIN} caracteres. No se cambió nada.`);
  process.exit(1);
}

const sal = crypto.randomBytes(16).toString("hex");
const derivar = (c) => crypto.scryptSync(c.normalize("NFKC"), sal, 64, { N: 16384, r: 8, p: 1 }).toString("hex");
const hash = derivar(clave);
const secreto = crypto.randomBytes(32).toString("hex");
fs.mkdirSync(path.dirname(FILE), { recursive: true });
fs.writeFileSync(FILE, JSON.stringify({ sal, hash, secreto }, null, 2), { encoding: "utf8", mode: 0o600 });

// Comprobación: se vuelve a leer el archivo y se verifica con la misma contraseña.
const guardado = JSON.parse(fs.readFileSync(FILE, "utf8"));
if (guardado.hash !== derivar(clave)) {
  console.error("Algo salió mal al guardar. Probá de nuevo.");
  process.exit(1);
}
console.log(`Listo: contraseña de ${[...clave].length} caracteres guardada. Las sesiones abiertas se cerraron y los intentos bloqueados se destrabaron.`);
