// Panel de la encargada: inicio de sesión y gestión de actividades.
(function () {
  const vistaLogin = document.getElementById("vistaLogin");
  const vistaPanel = document.getElementById("vistaPanel");
  const botonSalir = document.getElementById("cerrarSesion");
  const mensajeLogin = document.getElementById("mensajeLogin");
  const mensajeActividad = document.getElementById("mensajeActividad");
  const lista = document.getElementById("listaActividades");
  const campoFecha = document.getElementById("fecha");

  function fechaLocal() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function mostrar(elemento, texto, tipo) {
    elemento.textContent = texto;
    elemento.className = "mensaje-form " + (tipo || "");
  }
  async function pedir(url, opciones) {
    const respuesta = await fetch(url, opciones);
    let datos = {};
    try { datos = await respuesta.json(); } catch { /* sin cuerpo */ }
    if (!respuesta.ok) {
      const e = new Error(datos.error || "Ocurrió un error.");
      e.status = respuesta.status;
      throw e;
    }
    return datos;
  }
  const enviarJSON = (metodo, cuerpo) => ({
    method: metodo,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
  });

  function verPanel(autenticado) {
    vistaLogin.hidden = autenticado;
    vistaPanel.hidden = !autenticado;
    botonSalir.hidden = !autenticado;
    if (autenticado) {
      campoFecha.min = fechaLocal();
      cargarLista();
    }
  }

  async function cargarLista() {
    try {
      const actividades = await pedir(`/api/actividades?desde=${fechaLocal()}`);
      lista.replaceChildren();
      if (!actividades.length) {
        const vacio = document.createElement("li");
        vacio.className = "lista-vacia";
        vacio.textContent = "No hay actividades próximas.";
        lista.appendChild(vacio);
        return;
      }
      for (const a of actividades) {
        const item = document.createElement("li");
        const texto = document.createElement("div");
        const principal = document.createElement("strong");
        const [anio, mes, dia] = a.fecha.split("-");
        principal.textContent = `${dia}/${mes}/${anio} · ${a.hora} h · ${a.titulo}`;
        texto.appendChild(principal);
        if (a.descripcion) {
          const detalle = document.createElement("span");
          detalle.className = "detalle";
          detalle.textContent = a.descripcion;
          texto.appendChild(detalle);
        }
        const eliminar = document.createElement("button");
        eliminar.type = "button";
        eliminar.textContent = "Eliminar";
        eliminar.setAttribute("aria-label", `Eliminar ${a.titulo}`);
        eliminar.addEventListener("click", async () => {
          if (!window.confirm(`¿Eliminar "${a.titulo}" del calendario?`)) return;
          try {
            await pedir(`/api/actividades/${a.id}`, { method: "DELETE" });
            mostrar(mensajeActividad, "Actividad eliminada.", "ok");
            cargarLista();
          } catch (e) {
            if (e.status === 401) return verPanel(false);
            mostrar(mensajeActividad, e.message, "error");
          }
        });
        item.append(texto, eliminar);
        lista.appendChild(item);
      }
    } catch (e) {
      mostrar(mensajeActividad, e.message, "error");
    }
  }

  document.getElementById("formLogin").addEventListener("submit", async (evento) => {
    evento.preventDefault();
    mostrar(mensajeLogin, "");
    try {
      await pedir("/api/login", enviarJSON("POST", {
        usuario: document.getElementById("usuario").value,
        clave: document.getElementById("clave").value,
      }));
      document.getElementById("clave").value = "";
      verPanel(true);
    } catch (e) {
      mostrar(mensajeLogin, e.message, "error");
    }
  });

  document.getElementById("formActividad").addEventListener("submit", async (evento) => {
    evento.preventDefault();
    mostrar(mensajeActividad, "");
    try {
      await pedir("/api/actividades", enviarJSON("POST", {
        fecha: campoFecha.value,
        hora: document.getElementById("hora").value,
        titulo: document.getElementById("titulo").value,
        descripcion: document.getElementById("descripcion").value,
      }));
      evento.target.reset();
      mostrar(mensajeActividad, "Actividad agregada al calendario.", "ok");
      cargarLista();
    } catch (e) {
      if (e.status === 401) return verPanel(false);
      mostrar(mensajeActividad, e.message, "error");
    }
  });

  botonSalir.addEventListener("click", async () => {
    try { await pedir("/api/logout", enviarJSON("POST", {})); } catch { /* ya sin sesión */ }
    verPanel(false);
  });

  pedir("/api/sesion").then((s) => verPanel(s.autenticado)).catch(() => verPanel(false));
})();
