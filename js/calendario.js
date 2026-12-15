// Calendario público: muestra por semanas las actividades que publica la encargada.
(function () {
  const contenedor = document.getElementById("semana");
  if (!contenedor) return;

  const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const rango = document.getElementById("semanaRango");
  const botonAnterior = document.getElementById("semanaAnterior");
  const botonSiguiente = document.getElementById("semanaSiguiente");

  function lunesDe(fecha) {
    const d = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }
  function sumarDias(fecha, n) {
    const d = new Date(fecha);
    d.setDate(d.getDate() + n);
    return d;
  }
  function iso(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  const lunesActual = lunesDe(new Date());
  let lunes = new Date(lunesActual);
  let pedido = 0; // evita que una respuesta vieja pise a una más nueva

  function aviso(texto) {
    contenedor.replaceChildren();
    const p = document.createElement("p");
    p.className = "semana-aviso";
    p.textContent = texto;
    contenedor.appendChild(p);
  }

  function dibujar(actividades) {
    const hoy = iso(new Date());
    contenedor.replaceChildren();
    for (let i = 0; i < 7; i++) {
      const dia = sumarDias(lunes, i);
      const clave = iso(dia);
      const tarjeta = document.createElement("div");
      tarjeta.className = "dia" + (clave === hoy ? " hoy" : "");
      const titulo = document.createElement("h3");
      titulo.textContent = `${DIAS[dia.getDay()]} ${dia.getDate()}`;
      tarjeta.appendChild(titulo);
      for (const a of actividades.filter((x) => x.fecha === clave)) {
        const evento = document.createElement("div");
        evento.className = "evento";
        const hora = document.createElement("span");
        hora.className = "hora";
        hora.textContent = `${a.hora} h`;
        const nombre = document.createElement("span");
        nombre.className = "titulo";
        nombre.textContent = a.titulo;
        evento.append(hora, nombre);
        if (a.descripcion) evento.append(document.createTextNode(a.descripcion));
        tarjeta.appendChild(evento);
      }
      contenedor.appendChild(tarjeta);
    }
  }

  async function cargar() {
    const domingo = sumarDias(lunes, 6);
    rango.textContent = `${lunes.getDate()} de ${MESES[lunes.getMonth()]} – ${domingo.getDate()} de ${MESES[domingo.getMonth()]} de ${domingo.getFullYear()}`;
    botonAnterior.disabled = lunes <= lunesActual;
    const numero = ++pedido;
    try {
      const respuesta = await fetch(`/api/actividades?desde=${iso(lunes)}&hasta=${iso(domingo)}`);
      if (!respuesta.ok) throw new Error();
      const datos = await respuesta.json();
      if (numero === pedido) dibujar(datos);
    } catch {
      if (numero === pedido) aviso("No se pudo cargar el calendario. Inténtalo de nuevo más tarde.");
    }
  }

  botonAnterior.addEventListener("click", () => {
    if (lunes > lunesActual) {
      lunes = sumarDias(lunes, -7);
      cargar();
    }
  });
  botonSiguiente.addEventListener("click", () => {
    lunes = sumarDias(lunes, 7);
    cargar();
  });
  cargar();
})();
