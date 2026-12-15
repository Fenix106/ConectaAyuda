// API de Conecta Ayuda para Netlify (reemplaza las rutas /api/* de server.js).
// - Las actividades se guardan en Netlify Blobs (almacenamiento gratuito incluido en Netlify).
// - La sesión de la encargada es una cookie firmada (no hace falta memoria del servidor).
// - Usuario y contraseña salen de las variables de entorno ADMIN_USER y ADMIN_PASS.

import crypto from "node:crypto";
import { getStore } from "@netlify/blobs";

const DURACION_SESION = 2 * 60 * 60 * 1000; // 2 horas
const MAX_INTENTOS = 5;
const BLOQUEO = 15 * 60 * 1000; // 15 minutos

/* ---------- Utilidades ---------- */
function error(status, mensaje) {
  return Object.assign(new Error(mensaje), { status });
}
function json(status, datos, extra = {}) {
  return new Response(JSON.stringify(datos), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra },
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

async function leerJSON(req) {
  if (!String(req.headers.get("content-type") || "").startsWith("application/json")) {
    throw error(415, "Se esperaba JSON");
  }
  const texto = await req.text();
  if (texto.length > 10000) throw error(413, "Solicitud demasiado grande");
  try {
    return texto ? JSON.parse(texto) : {};
  } catch {
    throw error(400, "JSON inválido");
  }
}

function leerCookie(req, nombre) {
  const cabecera = req.headers.get("cookie") || "";
  for (const parte of cabecera.split(";")) {
    const [k, ...v] = parte.trim().split("=");
    if (k === nombre) return v.join("=");
  }
  return null;
}
const sha = (texto) => crypto.createHash("sha256").update(texto).digest();
const igualesSeguro = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));

/* ---------- Almacenamiento (Netlify Blobs) con escritura segura ---------- */
// Cada clave se lee junto con su "etag"; al guardar solo se acepta si nadie la cambió entretanto.
function crearAlmacen(store) {
  return {
    async leer(clave) {
      const r = await store.getWithMetadata(clave, { type: "json" });
      return r ? { datos: r.data, etag: r.etag } : { datos: null, etag: null };
    },
    async escribir(clave, datos, etag) {
      const opciones = etag ? { onlyIfMatch: etag } : { onlyIfNew: true };
      const r = await store.setJSON(clave, datos, opciones);
      return r.modified !== false;
    },
    async borrar(clave) {
      await store.delete(clave);
    },
  };
}

async function modificarActividades(almacen, cambio) {
  for (let i = 0; i < 12; i++) {
    if (i > 0) await new Promise((ok) => setTimeout(ok, Math.random() * 40 * i));
    const { datos, etag } = await almacen.leer("actividades");
    const lista = Array.isArray(datos) ? datos : [];
    const resultado = cambio(lista);
    if (await almacen.escribir("actividades", resultado.lista, etag)) return resultado.valor;
  }
  throw error(503, "El calendario está ocupado, inténtalo de nuevo.");
}

async function secretoSesion(almacen) {
  for (let i = 0; i < 3; i++) {
    const { datos } = await almacen.leer("config");
    if (datos && datos.secreto) return datos.secreto;
    await almacen.escribir("config", { secreto: crypto.randomBytes(32).toString("hex") }, null);
  }
  throw error(500, "No se pudo preparar la sesión");
}

/* ---------- Sesión firmada ---------- */
function firmar(secreto, carga) {
  return crypto.createHmac("sha256", secreto).update(carga).digest("base64url");
}
function crearToken(secreto) {
  const carga = Buffer.from(JSON.stringify({ exp: Date.now() + DURACION_SESION, n: crypto.randomUUID() })).toString("base64url");
  return carga + "." + firmar(secreto, carga);
}
function tokenValido(secreto, token) {
  if (!token) return false;
  const [carga, firma] = token.split(".");
  if (!carga || !firma) return false;
  const esperada = Buffer.from(firmar(secreto, carga));
  const recibida = Buffer.from(firma);
  if (esperada.length !== recibida.length || !crypto.timingSafeEqual(esperada, recibida)) return false;
  try {
    return JSON.parse(Buffer.from(carga, "base64url").toString("utf8")).exp > Date.now();
  } catch {
    return false;
  }
}

/* ---------- Manejador ---------- */
export function crearManejador({ store, env }) {
  const almacen = crearAlmacen(store);

  async function haySesion(req) {
    const token = leerCookie(req, "sid");
    if (!token) return false;
    return tokenValido(await secretoSesion(almacen), token);
  }

  async function manejar(req, context) {
    const url = new URL(req.url);
    const ruta = url.pathname;
    const metodo = req.method;
    const seguro = url.protocol === "https:";
    const cookie = (valor, maxAge) =>
      `sid=${valor}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}` + (seguro ? "; Secure" : "");

    // Protección básica contra peticiones desde otros sitios.
    const origen = req.headers.get("origin");
    if (metodo !== "GET" && origen) {
      let host = "";
      try { host = new URL(origen).host; } catch { /* origen inválido */ }
      if (host !== url.host && host !== req.headers.get("host")) throw error(403, "Origen no permitido");
    }

    if (ruta === "/api/actividades" && metodo === "GET") {
      const desde = url.searchParams.get("desde");
      const hasta = url.searchParams.get("hasta");
      if ((desde && !fechaValida(desde)) || (hasta && !fechaValida(hasta))) throw error(400, "Rango de fechas inválido");
      const { datos } = await almacen.leer("actividades");
      const lista = (Array.isArray(datos) ? datos : [])
        .filter((a) => (!desde || a.fecha >= desde) && (!hasta || a.fecha <= hasta))
        .sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora))
        .map(publica);
      return json(200, lista);
    }

    if (ruta === "/api/sesion" && metodo === "GET") {
      return json(200, { autenticado: await haySesion(req) });
    }

    if (ruta === "/api/login" && metodo === "POST") {
      const usuarioReal = env.ADMIN_USER || "encargada";
      const claveReal = env.ADMIN_PASS;
      if (!claveReal) throw error(503, "Falta configurar ADMIN_PASS en Netlify.");

      const ip = (context && context.ip) || req.headers.get("x-nf-client-connection-ip") || "desconocida";
      const claveIntentos = "intentos-" + sha(ip).toString("hex").slice(0, 32);
      const registro = (await almacen.leer(claveIntentos)).datos;
      if (registro && Date.now() < registro.hasta && registro.n >= MAX_INTENTOS) {
        throw error(429, "Demasiados intentos. Espera 15 minutos e inténtalo de nuevo.");
      }

      const cuerpo = await leerJSON(req);
      const usuario = String(cuerpo.usuario || "").slice(0, 200);
      const clave = String(cuerpo.clave || "").slice(0, 200);
      const usuarioOk = igualesSeguro(usuario, usuarioReal);
      const claveOk = igualesSeguro(clave, claveReal);
      if (!(usuarioOk && claveOk)) {
        const n = registro && Date.now() < registro.hasta ? registro.n + 1 : 1;
        await store.setJSON(claveIntentos, { n, hasta: Date.now() + BLOQUEO });
        throw error(401, "Usuario o contraseña incorrectos.");
      }
      if (registro) await almacen.borrar(claveIntentos);
      const token = crearToken(await secretoSesion(almacen));
      return json(200, { autenticado: true }, { "Set-Cookie": cookie(token, DURACION_SESION / 1000) });
    }

    if (ruta === "/api/logout" && metodo === "POST") {
      return json(200, { autenticado: false }, { "Set-Cookie": cookie("", 0) });
    }

    // Desde aquí solo la encargada.
    const esActividades = ruta === "/api/actividades";
    const coincideId = ruta.match(/^\/api\/actividades\/([0-9a-f-]{36})$/);
    if ((esActividades && metodo === "POST") || (coincideId && metodo === "DELETE")) {
      if (!(await haySesion(req))) throw error(401, "Debes iniciar sesión.");

      if (esActividades) {
        const nueva = validarActividad(await leerJSON(req));
        const actividad = await modificarActividades(almacen, (lista) => {
          if (lista.some((a) => a.fecha === nueva.fecha && a.hora === nueva.hora)) {
            throw error(409, "Ya existe una actividad en ese día y horario.");
          }
          const creada = { id: crypto.randomUUID(), ...nueva };
          return { lista: [...lista, creada], valor: creada };
        });
        return json(201, publica(actividad));
      }

      await modificarActividades(almacen, (lista) => {
        const resto = lista.filter((a) => a.id !== coincideId[1]);
        if (resto.length === lista.length) throw error(404, "La actividad no existe.");
        return { lista: resto, valor: true };
      });
      return json(200, { ok: true });
    }

    throw error(404, "No encontrado");
  }

  return async (req, context) => {
    try {
      return await manejar(req, context);
    } catch (e) {
      const status = e.status || 500;
      if (status === 500) console.error(e);
      return json(status, { error: status === 500 ? "Error del servidor" : e.message });
    }
  };
}

export default async (req, context) => {
  const store = getStore({ name: "conectaayuda", consistency: "strong" });
  return crearManejador({ store, env: process.env })(req, context);
};

export const config = { path: "/api/*" };
