// IMPORTANTE: reemplaza este número por el WhatsApp real del asilo.
// Formato internacional: 51 + número, sin +, espacios ni guiones.
const NUMERO_WHATSAPP = "51956516046";

const mensajes = {
  general: "¡Hola! Vi la página Conecta Ayuda y quisiera recibir más información sobre la Casa de Reposo Mis Tatas.",
  donar: "¡Hola! Vi la página Conecta Ayuda y quisiera colaborar con la Casa de Reposo Mis Tatas mediante una donación. ¿Podrían indicarme qué artículos necesitan (por ejemplo, pañales) y cómo puedo coordinar la entrega?",
  voluntario: "¡Hola! Estoy interesado(a) en ser voluntario(a) en la Casa de Reposo Mis Tatas. ¿Podrían brindarme información sobre los horarios y las actividades en las que puedo apoyar?",
  certificados: "¡Hola! Quisiera recibir información sobre las prácticas para estudiantes de medicina y los certificados que brinda la Casa de Reposo Mis Tatas."
};

function abrirWhatsApp(tipo) {
  if (NUMERO_WHATSAPP.includes("X")) {
    alert("Primero configura el número de WhatsApp del asilo en el archivo js/script.js.");
    return;
  }
  const texto = encodeURIComponent(mensajes[tipo] || mensajes.general);
  const url = `https://wa.me/${NUMERO_WHATSAPP}?text=${texto}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

document.querySelectorAll("[data-whatsapp]").forEach((elemento) => {
  elemento.addEventListener("click", (evento) => {
    evento.preventDefault();
    abrirWhatsApp(elemento.dataset.whatsapp);
  });
});

// Menú adaptable para celulares.
const menuToggle = document.getElementById("menuToggle");
const navegacion = document.getElementById("navegacion");
if (menuToggle && navegacion) {
  menuToggle.addEventListener("click", () => {
    const abierto = navegacion.classList.toggle("visible");
    menuToggle.setAttribute("aria-expanded", String(abierto));
  });
  navegacion.querySelectorAll("a").forEach((enlace) => {
    enlace.addEventListener("click", () => navegacion.classList.remove("visible"));
  });
}

// Chatbot básico de preguntas frecuentes (solo en la página de inicio). No utiliza inteligencia artificial externa.
const chatVentana = document.getElementById("chatVentana");
if (chatVentana) {
  const chatMensajes = document.getElementById("chatMensajes");
  const chatInput = document.getElementById("chatInput");

  const abrirChat = () => {
    chatVentana.classList.add("abierto");
    chatVentana.setAttribute("aria-hidden", "false");
    chatInput.focus();
  };
  const cerrarChat = () => {
    chatVentana.classList.remove("abierto");
    chatVentana.setAttribute("aria-hidden", "true");
  };
  document.getElementById("chatFlotante").addEventListener("click", () => {
    chatVentana.classList.contains("abierto") ? cerrarChat() : abrirChat();
  });
  document.getElementById("cerrarChat").addEventListener("click", cerrarChat);

  const agregarMensaje = (texto, tipo) => {
    const burbuja = document.createElement("div");
    burbuja.className = `mensaje ${tipo}`;
    burbuja.textContent = texto;
    chatMensajes.appendChild(burbuja);
    chatMensajes.scrollTop = chatMensajes.scrollHeight;
  };

  const responder = (pregunta) => {
    const texto = pregunta.toLowerCase();
    let respuesta = "Gracias por tu interés. Para recibir información precisa, puedes comunicarte directamente con el asilo mediante el botón de WhatsApp.";
    if (texto.includes("don") || texto.includes("víver") || texto.includes("alimento")) {
      respuesta = "¡Gracias por querer ayudar! Pulsa el botón “Quiero donar” para escribir al asilo por WhatsApp y coordinar qué artículos entregar y cuándo.";
    } else if (texto.includes("volunt") || texto.includes("ayudar") || texto.includes("visita")) {
      respuesta = "¡Qué bueno que quieras colaborar! Pulsa “Quiero ser voluntario” para consultar horarios y actividades disponibles. También puedes revisar el calendario de actividades.";
    } else if (texto.includes("certif") || texto.includes("medicina") || texto.includes("práctica") || texto.includes("practica")) {
      respuesta = "La Casa de Reposo Mis Tatas ofrece prácticas para estudiantes de medicina, con certificados. Entra a “Certificaciones” y pulsa “Solicitar información” para consultar los requisitos y condiciones.";
    } else if (texto.includes("horario") || texto.includes("ubic") || texto.includes("direc")) {
      respuesta = "Para confirmar horarios de visita y ubicación, comunícate con el asilo mediante el botón de WhatsApp.";
    }
    setTimeout(() => agregarMensaje(respuesta, "bot"), 350);
  };

  document.getElementById("chatForm").addEventListener("submit", (evento) => {
    evento.preventDefault();
    const pregunta = chatInput.value.trim();
    if (!pregunta) return;
    agregarMensaje(pregunta, "usuario");
    chatInput.value = "";
    responder(pregunta);
  });

  document.querySelectorAll("[data-pregunta]").forEach((boton) => {
    boton.addEventListener("click", () => {
      const preguntas = {
        donaciones: "¿Cómo puedo donar?",
        voluntariado: "Quiero ser voluntario",
        certificados: "Quisiera información sobre certificados para estudiantes de medicina"
      };
      const pregunta = preguntas[boton.dataset.pregunta];
      agregarMensaje(pregunta, "usuario");
      responder(pregunta);
    });
  });
}
