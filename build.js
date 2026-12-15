"use strict";
// Prepara la carpeta "public/" que Netlify publica: páginas, css, js, img y Bootstrap.
// Uso: npm run build

const fs = require("fs");
const path = require("path");

const RAIZ = __dirname;
const SALIDA = path.join(RAIZ, "public");

fs.rmSync(SALIDA, { recursive: true, force: true });
fs.mkdirSync(SALIDA, { recursive: true });

for (const archivo of ["index.html", "certificaciones.html", "admin.html"]) {
  fs.copyFileSync(path.join(RAIZ, archivo), path.join(SALIDA, archivo));
}
for (const carpeta of ["css", "js", "img"]) {
  fs.cpSync(path.join(RAIZ, carpeta), path.join(SALIDA, carpeta), { recursive: true });
}
// Las páginas cargan Bootstrap desde esta misma ruta.
fs.cpSync(
  path.join(RAIZ, "node_modules", "bootstrap", "dist"),
  path.join(SALIDA, "node_modules", "bootstrap", "dist"),
  { recursive: true },
);

console.log("Listo: carpeta public/ generada.");
