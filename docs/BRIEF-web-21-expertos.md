# Brief para el equipo que rediseña pymia.lat: los 21 expertos

**Para:** el equipo de agentes que trabaja en `pymia-os-web-v2` (rama `redesign/web-v2`).
**De:** la oficina virtual de Pymia.Lat (PYMIA.LAT HQ). Catálogo aprobado por Freddy el 5 de diciembre de 2026.
**Fecha:** 5 de diciembre de 2026.

## Objetivo

La web y la oficina virtual deben decir exactamente lo mismo: los mismos 21 agentes, con los mismos nombres, áreas y problemas que resuelven. La oficina virtual es una torre donde cada agente trabaja en su piso. La web se convierte en su vitrina.

La idea que se publica:

- **Un problema de tu pyme, un experto.** Cada agente resuelve un problema concreto, dicho con las palabras del dueño.
- **Un problema complejo, un equipo.** ORION reúne a varios expertos con miradas distintas y entrega una sola recomendación.

## Decisiones ya tomadas por Freddy

| Tema | Valor que va en toda la web |
| --- | --- |
| Agentes | **21** |
| Diagnóstico Digital | **USD 299** |
| Duración del diagnóstico | **1–2 horas** |

Hay que corregir donde la web dice otra cosa:

- **"23 agentes":** `terminos/index.html:54` y `onepager.html:247`.
- **Precio USD 239:** `/farma`, `/pagar` y `/terminos`.
- **Duración "30 minutos" o "~25 minutos":** `/farma`, `/gracias` y `/diagnostico`. Si la entrevista con MINERVA dura unos 25 minutos, se presenta como parte del diagnóstico de 1–2 horas, no como su duración total.

## Catálogo aprobado y archivo de datos

Freddy aprobó los 21 expertos de este brief. Los cinco nombres que la web ya muestra (ORION, ATHENA, KRONOS, LUMINA, PROVA) se mantienen.

El catálogo existe como archivo de datos:
`C:\Users\Freddy\Documents\GitHub\MENTORIA PROF. DAVID PADILLA\OFICINA VIRTUAL\dubai-2026\src\data\catalogo-pymia.json`

Cópienlo a la web (por ejemplo, a `assets/data/catalogo-pymia.json`) y generen desde él las tarjetas de los 21, la sección de problemas, los equipos y la línea de "quién trabaja" de cada servicio. Si un texto cambia, se cambia en el archivo y se vuelve a copiar; no se edita a mano en el HTML. La publicación sigue el flujo de siempre: Freddy revisa antes de subir.

## Por qué 21 y no 23, 28 o 31

Dentro de Pymia circulan cuatro cifras:

- **23:** la matriz de agentes y los términos.
- **28:** las funciones que corren en Netlify (ZEUS, IRIS, POSEIDON, HERMES y otras).
- **31:** el portal del cliente.

Esas cifras cuentan la maquinaria interna con la que Pymia capta, entrega y se gobierna. **La web solo publica los 21 expertos que trabajan para el cliente.** La maquinaria interna no se nombra ni se cuenta en las páginas públicas.

## La puerta de entrada (fuera del conteo de 21, como hoy)

| Agente | Qué hace |
| --- | --- |
| DIANA | Recibe a cada visitante en el chat y por WhatsApp, entiende qué le pasa y lo deriva. |
| MINERVA | Hace el Diagnóstico Digital y decide si el problema lo resuelve **un experto** o **un equipo**. |

## Los 21 expertos

| # | Agente | Área | El problema de la pyme (en sus palabras) | Qué hace |
| --- | --- | --- | --- | --- |
| 1 | ORION | Dirección | "Hago de todo y no sé por dónde empezar." | Ordena prioridades, arma el plan y coordina a los equipos de expertos. |
| 2 | DÉDALO | Dirección | "Quiero crecer o lanzar algo nuevo y no sé si conviene." | Evalúa nuevos productos, mercados y modelos de negocio. |
| 3 | PLUTO | Finanzas | "No sé si gano plata y me falta caja." | Flujo de caja, presupuesto, rentabilidad y financiamiento. |
| 4 | ATLAS | Finanzas | "No sé cuánto me cuesta cada producto ni si mis precios cubren los costos." | Costeo por producto y servicio, márgenes y precios. |
| 5 | CLIO | Finanzas | "Los impuestos y la contabilidad me superan." | Contabilidad, impuestos y vencimientos fiscales. |
| 6 | MIDAS | Finanzas | "Me deben plata y cobro tarde." | Facturación, cobranza y conciliación de pagos. |
| 7 | VENUS | Comercial | "Vendo poco y me cuesta cerrar." | Proceso de ventas, propuestas y seguimiento de oportunidades. |
| 8 | ATHENA | Comercial | "Nadie conoce mi marca." | Marketing, contenidos y LinkedIn. |
| 9 | HELIOS | Comercial | "No aparezco en Google ni en redes." | Web, SEO, redes sociales y comercio electrónico. |
| 10 | APOLLO | Comercial | "Pierdo clientes y no hago seguimiento." | Atención y posventa, fidelización y satisfacción. |
| 11 | KRONOS | Operaciones | "Todo depende de personas y de planillas." | Procesos, tiempos y productividad. |
| 12 | DEMETER | Operaciones | "Se me vence, me sobra o me falta mercadería." | Inventario, stock y vencimientos (el corazón de Vencimiento Cero). |
| 13 | ODISEO | Operaciones | "Compro caro, tarde o mal, y la entrega falla." | Compras, proveedores y logística. |
| 14 | HESTIA | Personas | "Me cuesta contratar, retener y organizar al equipo." | Selección, sueldos, roles, clima y desempeño. |
| 15 | QUIRÓN | Personas | "Mi equipo no sabe usar la tecnología." | Capacitación del equipo en IA y herramientas. |
| 16 | TEMIS | Legal y cumplimiento | "Firmo contratos sin entenderlos." | Contratos, protección de datos y términos. |
| 17 | HEFESTO | Legal y cumplimiento | "Me ahogan las habilitaciones y los entes de control." | Regulación sectorial (ANMAT y otros entes) y habilitaciones. |
| 18 | PROVA | Legal y cumplimiento | "Cometemos los mismos errores una y otra vez." | Calidad, ISO 9001 y control de procesos. |
| 19 | PROMETEO | Legal y cumplimiento | "Si se cae el sistema o me hackean, me fundo." | Riesgos, ciberseguridad y continuidad del negocio. |
| 20 | LUMINA | Datos y tecnología | "Decido a ciegas, sin números." | Tableros, indicadores y reportes. |
| 21 | NEXUS | Datos y tecnología | "Nada está conectado y copio datos a mano." | Automatización e integración de sistemas (el núcleo de Automatización Express). |

Son siete áreas: Dirección (2), Finanzas (4), Comercial (4), Operaciones (3), Personas (2), Legal y cumplimiento (4) y Datos y tecnología (2).

## Problemas complejos: equipos de expertos

ORION convoca al equipo; cada experto aporta su mirada y ORION entrega una sola recomendación. En la torre se reúnen en la sala de reuniones. Ejemplos para la web:

| Problema complejo | Equipo |
| --- | --- |
| "Vendemos más pero ganamos menos." | ATLAS, PLUTO, LUMINA y KRONOS |
| "Se nos vence o falta mercadería." | DEMETER, ODISEO, LUMINA y, en farma, HEFESTO |
| "Queremos vender más sin contratar." | VENUS, ATHENA, HELIOS, NEXUS y APOLLO |
| "Cobramos tarde y nos falta caja." | MIDAS, PLUTO, CLIO y VENUS |
| "Queremos profesionalizar la empresa o certificarla." | PROVA, KRONOS, TEMIS y HESTIA |

## Cómo se conectan los servicios con los expertos

| Servicio | Quién trabaja |
| --- | --- |
| Evaluador ADN (gratis) | Mide los procesos y sugiere el experto que más ayuda. |
| Diagnóstico Digital, USD 299, 1–2 horas | MINERVA diagnostica y asigna un experto o un equipo. |
| Automatización Express, USD 799, 5–7 días | Un experto define los 3 automatismos y NEXUS los implementa. |
| Transformación Total, USD 2.499, 60 días | Los 21 expertos, coordinados por ORION. |

## Qué cambiar en la web

1. **Sección del equipo (home).** Reemplazar "ORION, ATHENA, KRONOS, LUMINA, PROVA + 16 agentes especializados" por los 21 con nombre, agrupados en las 7 áreas. Cada tarjeta lleva el nombre, el área y el problema que resuelve, en palabras del dueño.
2. **Nueva sección "¿Qué le pasa a tu pyme?"** El visitante elige su problema y ve qué experto lo resuelve. Si marca varios, se le muestra el equipo que lo resolvería. El CTA es el de siempre: "Pedir diagnóstico".
3. **Cómo funciona.** Explicarlo en tres pasos: DIANA te recibe, MINERVA te diagnostica, y te atiende un experto o un equipo.
4. **Servicios.** Agregar a cada paquete la línea de "quién trabaja" de la tabla anterior.
5. **El pico visual del rediseño.** Si se mantienen "las 21 luces sobre la ciudad", que cada luz sea uno de los 21 expertos, con su nombre al pasar el mouse.
6. **Farma y Vencimiento Cero.** Nombrar a DEMETER (stock y vencimientos) y a HEFESTO (ANMAT) donde hoy se habla de "la IA" en general.

## Qué no se toca

- No se publica la cifra 23, 28 ni 31, ni los nombres internos (ZEUS, IRIS, POSEIDON, HERMES y demás).
- No se inventan resultados, cifras ni testimonios. Esto sigue la regla del rediseño: solo casos reales y con fuente.
- No se modifican las funciones de producción. `netlify/functions/chat.js:29` hace que DIANA diga "23 agentes", pero cambiarlo no entra en el alcance del rediseño; queda anotado para después.
- Las páginas internas (portal, CEO Dashboard, organigrama, manual) quedan fuera, como ya estaba decidido.

## Regla de concordancia (para QA y el auditor final)

1. Los nombres, las áreas y la cifra 21 salen solo de `catalogo-pymia.json`, el archivo que comparten la web y la oficina virtual. La copia de la web debe ser idéntica a la de la oficina.
2. Antes de entregar, buscar en las 12 páginas públicas:
   - "23 agentes", "28 agentes", "31 agentes" y "17 agentes más".
   - "239".
   - "25 minutos" y "30 minutos", si se presentan como duración del diagnóstico.
3. Cada agente nombrado en la web debe estar en esta tabla, y cada uno de los 21 debe aparecer en la web.
