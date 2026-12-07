/**
 * Markdown simple (el que escriben los agentes) a HTML seguro: ## títulos,
 * **negrita**, *cursiva*, listas, citas (>) y separadores (* * *). Sirve para
 * mostrar las ediciones y para copiarlas con formato al editor de LinkedIn.
 */

function escapar(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function enLinea(s: string) {
  return escapar(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, "$1<em>$2</em>");
}

export function mdAHtml(md: string): string {
  const salida: string[] = [];
  let lista: "ul" | "ol" | null = null;
  let parrafo: string[] = [];
  const cerrarParrafo = () => {
    if (parrafo.length) salida.push(`<p>${parrafo.map(enLinea).join("<br>")}</p>`);
    parrafo = [];
  };
  const cerrarLista = () => {
    if (lista) salida.push(`</${lista}>`);
    lista = null;
  };
  for (const cruda of md.replace(/\r/g, "").split("\n")) {
    const l = cruda.trimEnd();
    const t = l.trim();
    if (!t) {
      cerrarParrafo();
      cerrarLista();
      continue;
    }
    if (/^(\* \* \*|---+|\*\*\*)$/.test(t)) {
      cerrarParrafo();
      cerrarLista();
      salida.push("<hr>");
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(t);
    if (h) {
      cerrarParrafo();
      cerrarLista();
      const n = Math.min(3, Math.max(2, h[1].length));
      salida.push(`<h${n}>${enLinea(h[2])}</h${n}>`);
      continue;
    }
    const cita = /^>\s?(.*)$/.exec(t);
    if (cita) {
      cerrarParrafo();
      cerrarLista();
      salida.push(`<blockquote>${enLinea(cita[1])}</blockquote>`);
      continue;
    }
    const ul = /^[-•]\s+(.*)$/.exec(t);
    const ol = /^\d+[.)]\s+(.*)$/.exec(t);
    if (ul || ol) {
      cerrarParrafo();
      const tipo = ul ? "ul" : "ol";
      if (lista !== tipo) {
        cerrarLista();
        salida.push(`<${tipo}>`);
        lista = tipo;
      }
      salida.push(`<li>${enLinea((ul ?? ol)![1])}</li>`);
      continue;
    }
    cerrarLista();
    parrafo.push(t);
  }
  cerrarParrafo();
  cerrarLista();
  return salida.join("\n");
}

/** El markdown como texto plano (para el portapapeles cuando no hay HTML). */
export function mdATexto(md: string): string {
  return md.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#{1,4}\s+/gm, "").replace(/^>\s?/gm, "");
}

/** Copia con formato (HTML) y, de respaldo, como texto. */
export async function copiar(md: string, conFormato = true): Promise<boolean> {
  try {
    if (conFormato && typeof ClipboardItem !== "undefined") {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([mdAHtml(md)], { type: "text/html" }),
          "text/plain": new Blob([mdATexto(md)], { type: "text/plain" }),
        }),
      ]);
    } else {
      await navigator.clipboard.writeText(conFormato ? mdATexto(md) : md);
    }
    return true;
  } catch {
    return false;
  }
}
