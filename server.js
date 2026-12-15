"use strict";
// Servidor de Conecta Ayuda. No necesita instalar nada más allá de lo que ya trae Node.
// Uso:  npm start   →   http://localhost:3000   (vista de la encargada: /admin)

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PUERTO = process.env.PORT || 3000;
const RAIZ = __dirname;
const CARPETA_DATOS = process.env.DATA_DIR || path.join(RAIZ, "data"); // en el hosting: la carpeta del disco persistente
const ARCHIVO_DB = path.join(CARPETA_DATOS, "db.json");
const DURACION_SESION = 2 * 60 * 60 * 1000; // 2 horas
const PRODUCCION = process.env.NODE_ENV === "production";

/* ---------- Contraseñas ---------- */
function hashClave(clave) {
  const sal = crypto.randomBytes(16);
  return sal.toString("hex") + ":" + crypto.scryptSync(clave, sal, 64).toString("hex");
}
function claveValida(clave, guardado) {
  const [salHex, hashHex] = guardado.split(":");
  const esperado = Buffer.from(hashHex, "hex");
  const real = crypto.scryptSync(clave, Buffer.from(salHex, "hex"), 64);
  return crypto.timingSafeEqual(esperado, real);
}

/* ---------- Base de datos (archivo JSON en /data) ---------- */
function guardarDB(db) {
  fs.mkdirSync(path.dirname(ARCHIVO_DB), { recursive: true });
  const temporal = ARCHIVO_DB + ".tmp";
  fs.writeFileSync(temporal, JSON.stringify(db, null, 2));
  fs.renameSync(temporal, ARCHIVO_DB);
}
function cargarDB() {
  if (fs.existsSync(ARCHIVO_DB)) return JSON.parse(fs.readFileSync(ARCHIVO_DB, "utf8"));
  // Primera ejecución: se crea la cuenta de la encargada.
  const usuario = process.env.ADMIN_USER || "encargada";
  const claveDefinida = process.env.ADMIN_PASS;
  const clave = claveDefinida || crypto.randomBytes(9).toString("base64url");
  const db = {
    admin: { usuario, clave: hashClave(clave) },
    // Solo en tu computadora se crea una actividad de ejemplo; en producción el calendario empieza vacío.
    actividades: PRODUCCION
      ? []
      : [
          {
            id: crypto.randomUUID(),
            fecha: "2026-12-16",
            hora: "14:00",
            titulo: "Chocolatada navideña",
            descripcion: "Compartir con los abuelitos por Navidad",
          },
        ],
  };
  guardarDB(db);
  console.log("\n=== Cuenta de la encargada creada ===");
  console.log("Usuario:    " + usuario);
  console.log(claveDefinida ? "Contraseña: la definida en ADMIN_PASS" : "Contraseña: " + clave + "   (anótala: no se vuelve a mostrar)");
  console.log("=====================================\n");
  return db;
}
const db = cargarDB();

/* ---------- Sesiones ---------- */
const sesiones = new Map(); // token -> expiración
setInterval(() => {
  const ahora = Date.now();
  for (const [token, expira] of sesiones) if (expira < ahora) sesiones.delete(token);
}, 10 * 60 * 1000).unref();

function leerCookie(req, nombre) {
  const cabecera = req.headers.cookie || "";
  for (const parte of cabecera.split(";")) {
    const [k, ...v] = parte.trim().split("=");
    if (k === nombre) return v.join("=");
  }
  return null;
}
function haySesion(req) {
  const token = leerCookie(req, "sid");
  if (!token) return false;
  const expira = sesiones.get(token);
  if (!expira || expira < Date.now()) {
    sesiones.delete(token);
    return false;
  }
  return true;
}
function cookieSesion(token, maxAge) {
  return `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}` + (PRODUCCION ? "; Secure" : "");
}

/* ---------- Límite de intentos de login ---------- */
function ipCliente(req) {
  // Detrás del proxy del hosting, la IP real es la última que agregó el proxy en X-Forwarded-For.
  const reenviada = req.headers["x-forwarded-for"];
  if (PRODUCCION && reenviada) return String(reenviada).split(",").pop().trim();
  return req.socket.remoteAddress || "desconocida";
}
const intentos = new Map(); // ip -> { n, hasta }
function bloqueado(ip) {
  const r = intentos.get(ip);
  if (!r) return false;
  if (Date.now() > r.hasta) {
    intentos.delete(ip);
    return false;
  }
  return r.n >= 5;
}
function falloLogin(ip) {
  const r = intentos.get(ip) || { n: 0, hasta: 0 };
  intentos.set(ip, { n: r.n + 1, hasta: Date.now() + 15 * 60 * 1000 });
}

/* ---------- Utilidades ---------- */
function error(status, mensaje) {
  return Object.assign(new Error(mensaje), { status });
}
function responderJSON(res, status, datos, extra = {}) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra });
  res.end(JSON.stringify(datos));
}
function leerJSON(req) {
  return new Promise((resolve, reject) => {
    if (!String(req.headers["content-type"] || "").startsWith("application/json")) {
      return reject(error(415, "Se esperaba JSON"));
    }
    const partes = [];
    let tam = 0;
    req.on("data", (c) => {
      tam += c.length;
      if (tam > 10000) {
        reject(error(413, "Solicitud demasiado grande"));
        req.destroy();
        return;
      }
      partes.push(c);
    });
    req.on("end", () => {
      try {
        resolve(partes.length ? JSON.parse(Buffer.concat(partes).toString("utf8")) : {});
      } catch {
        reject(error(400, "JSON inválido"));
      }
    });
    req.on("error", reject);
  });
}
function fechaValida(f) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return false;
  const [a, m, d] = f.split("-").map(Number);
  const x = new Date(Date.UTC(a, m - 1, d));
  return x.getUTCFullYear() === a && x.getUTCMonth() === m - 1 && x.getUTCDate() === d;
}
function validarActividad(cuerpo) {
  const fecha = String(cuerpo.fecha || "");
  const hora = String(cuerpo.hora || "");
  const titulo = String(cuerpo.titulo || "").trim();
  const descripcion = String(cuerpo.descripcion || "").trim();
  if (!fechaValida(fecha)) throw error(400, "La fecha no es válida.");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw error(400, "La hora no es válida.");
  if (titulo.length < 1 || titulo.length > 80) throw error(400, "El título debe tener entre 1 y 80 caracteres.");
  if (descripcion.length > 200) throw error(400, "La descripción puede tener hasta 200 caracteres.");
  return { fecha, hora, titulo, descripcion };
}
const publica = ({ id, fecha, hora, titulo, descripcion }) => ({ id, fecha, hora, titulo, descripcion });

/* ---------- API ---------- */
async function api(req, res, url, ruta) {
  const metodo = req.method;

  // Protección básica contra peticiones desde otros sitios.
  if (metodo !== "GET" && req.headers.origin) {
    let host = "";
    try { host = new URL(req.headers.origin).host; } catch { /* origen inválido */ }
    if (host !== req.headers.host) throw error(403, "Origen no permitido");
  }

  if (ruta === "/api/actividades" && metodo === "GET") {
    const desde = url.searchParams.get("desde");
    const hasta = url.searchParams.get("hasta");
    if ((desde && !fechaValida(desde)) || (hasta && !fechaValida(hasta))) throw error(400, "Rango de fechas inválido");
    const lista = db.actividades
      .filter((a) => (!desde || a.fecha >= desde) && (!hasta || a.fecha <= hasta))
      .sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora))
      .map(publica);
    return responderJSON(res, 200, lista);
  }

  if (ruta === "/api/sesion" && metodo === "GET") {
    return responderJSON(res, 200, { autenticado: haySesion(req) });
  }

  if (ruta === "/api/login" && metodo === "POST") {
    const ip = ipCliente(req);
    if (bloqueado(ip)) throw error(429, "Demasiados intentos. Espera 15 minutos e inténtalo de nuevo.");
    const cuerpo = await leerJSON(req);
    const usuario = String(cuerpo.usuario || "").slice(0, 200);
    const clave = String(cuerpo.clave || "").slice(0, 200);
    const claveOk = claveValida(clave, db.admin.clave); // siempre se calcula, para no revelar si el usuario existe
    if (!(usuario === db.admin.usuario && claveOk)) {
      falloLogin(ip);
      throw error(401, "Usuario o contraseña incorrectos.");
    }
    intentos.delete(ip);
    const token = crypto.randomBytes(32).toString("hex");
    sesiones.set(token, Date.now() + DURACION_SESION);
    return responderJSON(res, 200, { autenticado: true }, { "Set-Cookie": cookieSesion(token, DURACION_SESION / 1000) });
  }

  if (ruta === "/api/logout" && metodo === "POST") {
    const token = leerCookie(req, "sid");
    if (token) sesiones.delete(token);
    return responderJSON(res, 200, { autenticado: false }, { "Set-Cookie": cookieSesion("", 0) });
  }

  // Desde aquí solo la encargada.
  const esActividades = ruta === "/api/actividades";
  const coincideId = ruta.match(/^\/api\/actividades\/([0-9a-f-]{36})$/);
  if ((esActividades && metodo === "POST") || (coincideId && metodo === "DELETE")) {
    if (!haySesion(req)) throw error(401, "Debes iniciar sesión.");

    if (esActividades) {
      const nueva = validarActividad(await leerJSON(req));
      if (db.actividades.some((a) => a.fecha === nueva.fecha && a.hora === nueva.hora)) {
        throw error(409, "Ya existe una actividad en ese día y horario.");
      }
      const actividad = { id: crypto.randomUUID(), ...nueva };
      db.actividades.push(actividad);
      guardarDB(db);
      return responderJSON(res, 201, publica(actividad));
    }

    const antes = db.actividades.length;
    db.actividades = db.actividades.filter((a) => a.id !== coincideId[1]);
    if (db.actividades.length === antes) throw error(404, "La actividad no existe.");
    guardarDB(db);
    return responderJSON(res, 200, { ok: true });
  }

  throw error(404, "No encontrado");
}

/* ---------- Archivos estáticos (solo carpetas permitidas) ---------- */
const PAGINAS = {
  "/": "index.html",
  "/index.html": "index.html",
  "/certificaciones": "certificaciones.html",
  "/certificaciones.html": "certificaciones.html",
  "/admin": "admin.html",
  "/admin.html": "admin.html",
};
const CARPETAS = {
  "/css/": "css",
  "/js/": "js",
  "/img/": "img",
  "/node_modules/bootstrap/dist/": "node_modules/bootstrap/dist",
};
const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".map": "application/json",
  ".woff2": "font/woff2",
};

function enviarArchivo(req, res, archivo) {
  fs.stat(archivo, (err, info) => {
    if (err || !info.isFile()) return responderJSON(res, 404, { error: "No encontrado" });
    res.writeHead(200, {
      "Content-Type": TIPOS[path.extname(archivo).toLowerCase()] || "application/octet-stream",
      "Content-Length": info.size,
      "Cache-Control": "no-cache",
    });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(archivo).pipe(res);
  });
}

function estatico(req, res, ruta) {
  if (req.method !== "GET" && req.method !== "HEAD") throw error(405, "Método no permitido");
  if (PAGINAS[ruta]) return enviarArchivo(req, res, path.join(RAIZ, PAGINAS[ruta]));
  for (const [prefijo, carpeta] of Object.entries(CARPETAS)) {
    if (!ruta.startsWith(prefijo)) continue;
    let relativa;
    try { relativa = decodeURIComponent(ruta.slice(prefijo.length)); } catch { throw error(400, "Ruta inválida"); }
    if (relativa.includes("\0")) throw error(404, "No encontrado");
    const base = path.join(RAIZ, carpeta);
    const archivo = path.join(base, relativa);
    if (!archivo.startsWith(base + path.sep)) throw error(404, "No encontrado");
    return enviarArchivo(req, res, archivo);
  }
  throw error(404, "No encontrado");
}

/* ---------- Servidor ---------- */
const servidor = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "same-origin");
    if (url.pathname.startsWith("/api/")) return await api(req, res, url, url.pathname);
    return estatico(req, res, url.pathname);
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    if (res.headersSent) return res.end();
    responderJSON(res, status, { error: status === 500 ? "Error del servidor" : e.message });
  }
});

servidor.listen(PUERTO, () => {
  console.log(`Conecta Ayuda en http://localhost:${PUERTO}   (encargada: http://localhost:${PUERTO}/admin)`);
});
