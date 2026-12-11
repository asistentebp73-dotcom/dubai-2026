# Publicar la oficina en oficina.pymia.lat

La oficina vive en un servidor de DigitalOcean (`pymia-oficina`, 134.209.170.79). pymia.lat sigue en Netlify, igual que hoy: solo se agregan un registro DNS y un enlace.

**Cómo está armado el servidor:** aloja varias apps. Un **proxy central** (`/opt/proxy`, un único Caddy en los puertos 80 y 443) da el HTTPS de todos los dominios. Cada app se conecta a él por la red interna de Docker `web`, con un alias. La oficina es una de esas apps:

| Pieza | Dónde |
|---|---|
| Código de la oficina | `/opt/pymia/app` (lo sube `subir.sh`) |
| Datos (contraseña, llaves, publicaciones) | `/opt/pymia/datos` |
| Cuenta de servicio de Google | `/opt/pymia/secretos/vertex.json` |
| Sitio en el proxy | `/opt/proxy/sites/oficina.pymia.lat.caddy` → `pymia-app:3000` |
| Guía del servidor (todas las apps) | `/opt/LEEME-SERVIDOR.md` |

`deploy/Caddyfile` ya no se usa: queda como referencia.

> **Estado al 11/12/2026:** los pasos 1 a 4 ya están hechos y la oficina está en línea en https://oficina.pymia.lat. En el día a día solo hacen falta el paso 5 (actualizar) y el 6 (copia de seguridad). Los pasos 1 a 4 sirven para rearmar todo en un servidor nuevo.

Todos los comandos se escriben en **Git Bash**, dentro de la carpeta `dubai-2026`.

## 1. Crear el servidor (droplet)

En DigitalOcean: **Create → Droplets**.

| Opción | Elegir |
|---|---|
| Región | New York (NYC3): la más cercana a Argentina |
| Imagen | Ubuntu 24.04 (LTS) x64 |
| Tamaño | Basic → Regular → **2 GB / 1 CPU / 50 GB**, US$ 12 por mes |
| Autenticación | **SSH Key** → New SSH Key → pegá lo que muestra `cat ~/.ssh/id_ed25519.pub` |
| Nombre | `pymia-oficina` |
| Backups | Opcional: +US$ 2,40 por mes, una copia semanal del servidor entero |

El plan de 1 GB (US$ 6) también anda, pero compilar tarda mucho más.

Al terminar, DigitalOcean te muestra la **IP** del servidor. En esta guía aparece como `IP`.

## 2. Apuntar oficina.pymia.lat al servidor

En Netlify: **Domains → pymia.lat → DNS settings → Add new record**.

- Tipo: `A`
- Nombre: `oficina`
- Valor: la `IP` del servidor

Para comprobarlo, en unos minutos `nslookup oficina.pymia.lat` tiene que mostrar esa IP.

## 3. Preparar el servidor (una sola vez)

```bash
ssh root@IP 'bash -s' < deploy/preparar-servidor.sh
```

El script deja el servidor así:

- Docker instalado.
- Firewall con solo los puertos 22, 80 y 443 abiertos.
- SSH solo con llave, con fail2ban para frenar intentos de entrar.
- Actualizaciones de seguridad automáticas.
- 2 GB de memoria de intercambio.
- Hora de Argentina.

La primera vez, SSH pregunta si confiás en el servidor: respondé `yes`.

Después hay que armar el **proxy central** en `/opt/proxy`:

- La red de Docker `web`.
- El `docker-compose.yml` de Caddy.
- El comando `publicar-sitio`.

Está todo descripto en `/opt/LEEME-SERVIDOR.md` del servidor actual. Antes de dar de baja ese servidor, copiá esa guía y los archivos de `/opt/proxy`.

## 4. Subir la oficina (la primera vez)

```bash
bash deploy/subir.sh IP --primera-vez
```

Sube el código, tus datos (contraseña, llaves, publicaciones y newsletters) y la cuenta de servicio de Google. Esa cuenta va solo al servidor, nunca al repositorio. Después compila y arranca la oficina.

En un servidor nuevo, hay que publicar el dominio en el proxy una sola vez:

```bash
ssh root@IP "publicar-sitio oficina.pymia.lat pymia-app:3000"
```

La primera compilación tarda unos 5 minutos. Al final muestra:

`✔ Oficina en línea: https://oficina.pymia.lat/agentes-pymia`

Entrás con tu misma contraseña de siempre.

> Desde ese momento, **la oficina de verdad es la del servidor**: lo que produzca el equipo queda allá. La de tu computadora queda para probar cambios.

## 5. Actualizar después de un cambio

Hacé commit del cambio y corré:

```bash
bash deploy/subir.sh IP
```

Sube solo el código. Tus datos del servidor no se tocan.

## 6. Copia de seguridad

```bash
bash deploy/copia-de-seguridad.sh IP
```

Guarda los datos en `~/pymia-copias/`. Tiene llaves: cuidala como una contraseña.

## 7. El enlace desde pymia.lat

En la web (repositorio `pymia-os`, `index.html`) va un enlace junto a "CEO Dashboard", en el menú y en el pie:

```html
<a href="https://oficina.pymia.lat/agentes-pymia">Oficina virtual</a>
```

Sin la contraseña no se ve nada: quien entre ve solo la pantalla de acceso.

## Si algo falla

| Problema | Solución |
|---|---|
| Ver qué pasa en el servidor | `ssh root@IP 'cd /opt/pymia/app && docker compose -f deploy/docker-compose.prod.yml logs --tail 80'` |
| Reiniciar la oficina | `ssh root@IP 'cd /opt/pymia/app && docker compose -f deploy/docker-compose.prod.yml restart'` |
| Cambiar la contraseña en el servidor | `ssh -t root@IP 'cd /opt/pymia/app && docker compose -f deploy/docker-compose.prod.yml exec app node scripts/clave.mjs'` |
| No sale el certificado HTTPS | El DNS del paso 2 todavía no apunta a la IP: esperá unos minutos. Los registros del proxy se ven con `ssh root@IP 'docker logs --tail 50 proxy'`. |
| La oficina no aparece por internet | Revisá que el sitio esté publicado: `ssh root@IP 'publicar-sitio --lista'`. Tiene que figurar `oficina.pymia.lat`. |
