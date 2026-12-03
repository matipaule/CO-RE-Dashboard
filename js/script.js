/** 1. NAVEGACIÓN Y MENÚ **/
document.getElementById("menuToggle").addEventListener("click", () => {
    const abierto = document.getElementById("menuNav").classList.toggle("active");
    document.getElementById("menuToggle").setAttribute("aria-expanded", String(abierto));
});

const enlacesMenu = document.querySelectorAll('nav ul li a');
enlacesMenu.forEach(enlace => {
    enlace.addEventListener('click', (e) => {
        e.preventDefault();
        const target = enlace.dataset.seccion;
        activarSeccion(target);
        document.getElementById("menuNav").classList.remove("active");
        document.getElementById("menuToggle").setAttribute("aria-expanded", "false");
    });
});

function activarSeccion(id) {
    const copiaManual = document.getElementById("copiaManual");
    if (copiaManual) copiaManual.hidden = true;
    enlacesMenu.forEach(a => {
        a.classList.remove('active');
        if(a.dataset.seccion === id) a.classList.add('active');
    });
    
    document.querySelectorAll('main > .container > section').forEach(sec => {
        sec.className = sec.id === id ? 'pagina-activa card' : 'pagina-oculta card';
    });
    // Se recuerda la solapa para volver a ella al abrir: Inicio no es un paso obligado.
    try { localStorage.setItem("co_re_solapa", id); } catch (e) { /* sin storage: arranca en Inicio */ }
}

function solapaInicial() {
    let id = "";
    try { id = localStorage.getItem("co_re_solapa") || ""; } catch (e) { /* sin storage */ }
    return id && document.getElementById(id) && document.querySelector(`nav a[data-seccion="${id}"]`) ? id : "inicio";
}

function navegarA(seccionId) {
    activarSeccion(seccionId);
}

function navegarAModalidad(modalidad) {
    if (modalidad === "cuotas_sin_quita") {
        navegarA("cuotas");
        document.getElementById("tablaCuotas").scrollIntoView({ behavior: "smooth", block: "start" });
        return;
    }
    navegarA("quitas");
    const destino = modalidad === "quita_en_cuotas" ? "panelQuitaEnCuotas" : "tituloPagoUnico";
    document.getElementById(destino).scrollIntoView({ behavior: "smooth", block: "start" });
}

window.onload = () => {
    activarSeccion(solapaInicial());
    renderResumenes();
    renderCaja();
    // El calendario no deja elegir un vencimiento anterior a hoy (año equivocado).
    const hoyISO = PropuestaCore.isoDeFecha(new Date());
    ["fechaVencInput", "fechaVencInputQuita", "fechaVencManualInput", "fechaVencFDPInput"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.min = hoyISO;
    });
};

/** 2. FORMATEO Y ALERTAS DE INPUT **/
document.getElementById("saldoInput").addEventListener("input", function(e) {
    const v = e.target.value;
    const alerta = document.getElementById("alertaFormato");
    if (alerta) {
        if (v.includes('.') && !v.includes(',') && v.split('.').pop().length <= 2) {
            alerta.innerText = "⚠ ¿Usaste punto para decimales? Recordá usar la coma (,)";
        } else {
            alerta.innerText = "";
        }
    }
});

document.querySelectorAll('input').forEach(input => {
    input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            const section = input.closest('section').id;
            if (section === 'cuotas') calcularCuotas();
            if (section === 'quitas') generarEscalaQuitas();
        }
    });
});

/** 3. CALCULADORA DE CUOTAS **/
const estadoOfertas = {
    cuotas: new Map(),
    pagoUnico: new Map(),
    quitaEnCuotas: new Map()
};
const contextoCuotas = new Map();
const contextoQuitas = new Map();

function mostrarEstadoOfertas(id, disponible, motivo) {
    const estado = document.getElementById(id);
    if (estado) estado.textContent = disponible ? "" : motivo;
}

function invalidarNegociacion(mensaje) {
    estadoOfertas.cuotas.clear();
    estadoOfertas.pagoUnico.clear();
    estadoOfertas.quitaEnCuotas.clear();
    contextoCuotas.clear();
    contextoQuitas.clear();
    planElegido = null;
    ["#tablaCuotas tbody", "#tablaPagoUnico tbody", "#tablaQuitaEnCuotas tbody"].forEach((selector) => {
        const cuerpo = document.querySelector(selector);
        if (cuerpo) cuerpo.innerHTML = "";
    });
    const base = document.getElementById("saldoRedondeado");
    if (base) base.innerHTML = "";
    const atajos = document.getElementById("atajosCuotas");
    if (atajos) atajos.innerHTML = "";
    const selector = document.getElementById("selectorCuotas");
    if (selector) {
        selector.innerHTML = "";
        selector.disabled = true;
    }
    renderAccionPlan();
    renderResumenes();
    if (mensaje !== undefined) {
        ["estadoCuotas", "estadoPagoUnico", "estadoQuitaEnCuotas"].forEach((id) =>
            mostrarEstadoOfertas(id, false, mensaje)
        );
    }
}

function isoFechaLocal(fecha) {
    const mes = String(fecha.getMonth() + 1).padStart(2, "0");
    const dia = String(fecha.getDate()).padStart(2, "0");
    return fecha.getFullYear() + "-" + mes + "-" + dia;
}

function contextoCuotasDelCalculo(datos) {
    const input = document.getElementById("fechaVencInput");
    const vencimiento = input && input.value
        ? new Date(input.value + "T12:00:00")
        : new Date();
    if (!(input && input.value)) vencimiento.setDate(vencimiento.getDate() + 2);
    return Object.freeze({
        capital: datos.capital,
        totalConInteres: datos.totalConInteres,
        diasMora: datos.diasMora,
        fechaInicioMoraISO: datos.fechaInicioMoraISO,
        tipo: datos.tipo,
        nombre: datos.nombre,
        dni: datos.dni,
        productos: datos.productos,
        fechaVenc: vencimiento.toLocaleDateString("es-AR", { day: "2-digit", month: "long", year: "numeric" }),
        fechaVencISO: input && input.value ? input.value : isoFechaLocal(vencimiento),
        diaVenc: vencimiento.getDate(),
    });
}

/**
 * Aviso no bloqueante en lugar de alert(): no roba el foco mientras se pega en WhatsApp y
 * se cierra solo o con el botón. Los errores se anuncian a lectores de pantalla (role=alert).
 */
function avisar(mensaje) {
    let caja = document.getElementById("avisos");
    if (!caja) {
        caja = document.createElement("div");
        caja.id = "avisos";
        caja.className = "avisos";
        document.body.appendChild(caja);
    }
    const aviso = document.createElement("div");
    aviso.className = "aviso-flotante";
    aviso.setAttribute("role", "alert");
    const texto = document.createElement("p");
    texto.textContent = String(mensaje).replace(/^[\s❌⚠️✅💬]+/u, "").replace(/^ERROR:\s*/, "");
    const cerrar = document.createElement("button");
    cerrar.type = "button";
    cerrar.className = "aviso-cerrar";
    cerrar.setAttribute("aria-label", "Cerrar aviso");
    cerrar.textContent = "×";
    const quitar = () => aviso.remove();
    cerrar.addEventListener("click", quitar);
    aviso.append(texto, cerrar);
    caja.appendChild(aviso);
    // Solo se ve el último aviso: uno viejo junto a uno nuevo confunde.
    while (caja.children.length > 1) caja.firstChild.remove();
    setTimeout(quitar, 9000);
}

/** Primer campo visible de la lista (los mismos datos existen en varias solapas). */
function campoVisible(...ids) {
    return ids.find((id) => { const el = document.getElementById(id); return el && el.offsetParent !== null; }) || ids[0];
}

/**
 * Error junto al campo que hay que corregir: el texto queda debajo del campo, el campo se marca
 * como inválido, recibe el foco y el error se borra apenas se lo edita. Si el campo no está a la
 * vista (otra solapa), cae en el aviso flotante.
 */
function errorEnCampo(id, mensaje) {
    const campo = document.getElementById(id);
    const texto = String(mensaje).replace(/^[\s❌⚠️✅💬]+/u, "").replace(/^ERROR:\s*/, "");
    if (!campo || campo.offsetParent === null) { avisar(texto); return; }
    const ancla = campo.closest(".input-wrapper") || campo;
    const idError = id + "-error";
    let error = document.getElementById(idError);
    if (!error) {
        error = document.createElement("p");
        error.id = idError;
        error.className = "error-campo";
        error.setAttribute("role", "alert");
        ancla.after(error);
    }
    error.textContent = texto;
    campo.setAttribute("aria-invalid", "true");
    const descripcion = (campo.getAttribute("aria-describedby") || "").split(" ").filter(Boolean);
    if (!descripcion.includes(idError)) campo.setAttribute("aria-describedby", descripcion.concat(idError).join(" "));
    const limpiar = () => {
        error.remove();
        campo.removeAttribute("aria-invalid");
        const resto = (campo.getAttribute("aria-describedby") || "").split(" ").filter((x) => x && x !== idError);
        if (resto.length) campo.setAttribute("aria-describedby", resto.join(" "));
        else campo.removeAttribute("aria-describedby");
        campo.removeEventListener("input", limpiar);
        campo.removeEventListener("change", limpiar);
    };
    campo.addEventListener("input", limpiar);
    campo.addEventListener("change", limpiar);
    campo.focus({ preventScroll: true });
    campo.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

function calcularCuotas() {
    recalcularNegociacion();
    mostrarResultados("resultadosCuotas");
}

/**
 * Después de calcular, los resultados tienen que verse. En pantallas anchas ya están al
 * lado del formulario; en las angostas quedan abajo, así que se baja hasta ellos.
 */
function mostrarResultados(id) {
    const destino = document.getElementById(id);
    if (!destino || window.matchMedia("(min-width: 1180px)").matches) return;
    const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    destino.scrollIntoView({ behavior: quieto ? "auto" : "smooth", block: "start" });
}

/** Calcula las tres modalidades sobre una única foto de los datos compartidos. */
function recalcularNegociacion() {
    const venc = PropuestaCore.validarFechaVenc((document.getElementById("fechaVencInputQuita") || {}).value, new Date());
    if (!venc.ok) { invalidarNegociacion(venc.motivo); return; }
    invalidarNegociacion();
    const datos = Propuestas.leerDeuda();
    // Cada cálculo deja el caso en "Casos recientes" para volver a cargarlo sin Emerix.
    if (window.CasosRecientes) CasosRecientes.guardarDesdeFormulario();
    const cuotas = PropuestaCore.opcionesCuotas(datos);
    const quitas = PropuestaCore.opcionesQuita(datos);
    const contextoDeCuotas = contextoCuotasDelCalculo(datos);
    const contextoDeQuitas = contextoQuitasDelCalculo(datos);

    cuotas.opciones.forEach((opcion) => {
        estadoOfertas.cuotas.set(opcion.id, opcion);
        contextoCuotas.set(opcion.id, contextoDeCuotas);
    });
    quitas.pagoUnico.opciones.forEach((opcion) => {
        estadoOfertas.pagoUnico.set(opcion.id, opcion);
        contextoQuitas.set(opcion.id, contextoDeQuitas);
    });
    quitas.quitaEnCuotas.opciones.forEach((opcion) => {
        estadoOfertas.quitaEnCuotas.set(opcion.id, opcion);
        contextoQuitas.set(opcion.id, contextoDeQuitas);
    });

    mostrarEstadoOfertas("estadoCuotas", cuotas.disponible, cuotas.motivo);
    mostrarEstadoOfertas("estadoPagoUnico", quitas.pagoUnico.disponible, quitas.pagoUnico.motivo);
    mostrarEstadoOfertas("estadoQuitaEnCuotas", quitas.quitaEnCuotas.disponible, quitas.quitaEnCuotas.motivo);
    const saldo = document.getElementById("saldoRedondeado");
    if (saldo && cuotas.opciones.length) saldo.innerHTML = `<span>Saldo total a regularizar</span> <strong>$${cuotas.opciones[0].saldoTotal.toLocaleString("es-AR")}</strong>`;
    renderCuotas(cuotas.opciones);
    renderAtajosCuotas(cuotas.opciones);
    renderPagoUnico(quitas.pagoUnico.opciones);
    renderQuitaEnCuotas(quitas.quitaEnCuotas.opciones);
    renderResumenes({ cuotas, pagoUnico: quitas.pagoUnico, quitaEnCuotas: quitas.quitaEnCuotas });
}

let planElegido = null;

document.getElementById("nuevoCaso").addEventListener("click", () => {
    if (confirm("¿Iniciar un nuevo caso? Se descartarán los datos, planes y la selección del caso actual.")) {
        Caso.limpiar();
    }
});

Caso.suscribir(({ campos, reemplazo, economico }) => {
    if (reemplazo || economico) {
        invalidarNegociacion(reemplazo ? "" : "Recalculá las opciones con los datos actuales.");
    } else if (campos.some((c) => ["nombre", "dni", "prestamos", "cuotificaciones", "fechaVencISO"].includes(c))) {
        // Se renueva la presentación, nunca los importes calculados ni el plan elegido.
        const datos = Propuestas.leerDeuda();
        const vencimiento = campos.includes("fechaVencISO") ? contextoCuotasDelCalculo(datos) : null;
        [contextoCuotas, contextoQuitas].forEach((contextos) => contextos.forEach((foto, id) => {
            contextos.set(id, Object.freeze({ ...Caso.actualizarTitular(foto, datos),
                productos: Object.freeze({ ...datos.productos }),
                ...(vencimiento ? { fechaVenc: vencimiento.fechaVenc, fechaVencISO: vencimiento.fechaVencISO,
                    diaVenc: vencimiento.diaVenc } : {}) }));
        }));
    }
    if (reemplazo) {
        const primerContacto = document.querySelector('input[name="instanciaGestion"][value="primer"]');
        if (primerContacto) primerContacto.checked = true;
    }
    if (document.getElementById("resumenFDP")) actualizarResumenFDP();
});

function renderCuotas(opciones) {
    const cuerpo = document.querySelector("#tablaCuotas tbody");
    if (!cuerpo) return;
    cuerpo.innerHTML = "";
    opciones.forEach((opcion) => {
        const fila = document.createElement("tr");
        fila.id = `cuota-${opcion.id}`;
        fila.tabIndex = -1;
        // El motivo es el mismo en todas las filas y ya está en el resumen comercial: va como title.
        fila.innerHTML = `<td title="${String(opcion.motivoPrioridad).replace(/"/g, "&quot;")}"><strong class="prioridad-${opcion.prioridad}">${textoSemaforo(opcion)}</strong></td>` +
            `<td>${opcion.cuotas} cuotas</td>` +
            `<td>$${opcion.valorCuota.toLocaleString("es-AR")}</td>` +
            `<td>$${opcion.montoTotal.toLocaleString("es-AR")}</td>`;
        const acciones = document.createElement("td");
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "copiar-btn";
        boton.textContent = "Seleccionar";
        boton.addEventListener("click", () => seleccionarPlanCuotas(opcion.id));
        acciones.appendChild(boton);
        fila.appendChild(acciones);
        cuerpo.appendChild(fila);
    });
}

function renderAtajosCuotas(opciones) {
    const atajos = document.getElementById("atajosCuotas");
    const selector = document.getElementById("selectorCuotas");
    if (!atajos || !selector) return;
    atajos.innerHTML = "";
    selector.innerHTML = '<option value="">Seleccioná cuotas</option>';
    opciones.forEach((opcion) => {
        const option = document.createElement("option");
        option.value = opcion.id;
        option.textContent = `${opcion.cuotas} cuotas`;
        selector.appendChild(option);
        if ([3, 6, 12].includes(opcion.cuotas)) {
            const boton = document.createElement("button");
            boton.type = "button";
            boton.className = "copiar-btn";
            boton.textContent = `${opcion.cuotas} cuotas`;
            boton.addEventListener("click", () => seleccionarPlanCuotas(opcion.id));
            atajos.appendChild(boton);
        }
    });
    selector.disabled = opciones.length === 0;
    selector.onchange = () => {
        if (selector.value) seleccionarPlanCuotas(selector.value);
    };
}

function seleccionarPlanCuotas(id) {
    const opcion = estadoOfertas.cuotas.get(id);
    if (!opcion) {
        mostrarEstadoOfertas("estadoCuotas", false, "Recalculá las opciones con los datos actuales.");
        return;
    }
    planElegido = opcion;
    document.querySelectorAll("#tablaCuotas .esc-td-elegida")
        .forEach((fila) => fila.classList.remove("esc-td-elegida"));
    const fila = document.getElementById(`cuota-${id}`);
    if (fila) {
        fila.classList.add("esc-td-elegida");
    }
    const selector = document.getElementById("selectorCuotas");
    if (selector) selector.value = id;
    renderAccionPlan();
    if (document.activeElement.closest("#tablaCuotas")) {
        document.querySelector("#accionPlan button").focus();
    }
}

function planCuotasActual() {
    if (!vencimientoNegociacionValido()) return null;
    if (planElegido && estadoOfertas.cuotas.get(planElegido.id) === planElegido) return planElegido;
    mostrarEstadoOfertas("estadoCuotas", false, "Recalculá las opciones con los datos actuales.");
    return null;
}

function renderAccionPlan() {
    const fila = document.getElementById("accionPlan");
    if (!fila) return;

    if (!planElegido) { fila.hidden = true; return; }

    const p = planElegido;
    const texto = document.getElementById("accionPlanTexto");
    if (texto) {
        texto.innerHTML = `Acuerdo de Pago sin quita: <strong>${p.cuotas} cuotas</strong> — ` +
            `${p.cuotas} × $${p.valorCuota.toLocaleString("es-AR")} ` +
            `(total efectivo $${p.montoTotal.toLocaleString("es-AR")})`;
    }
    fila.hidden = false;
}

function copiarPlanElegido(btn) {
    const opcion = planCuotasActual();
    if (opcion) copiarPlan(opcion, btn);
}

function generarPDFPlanElegido() {
    const opcion = planCuotasActual();
    const contexto = opcion && contextoCuotas.get(opcion.id);
    if (!contexto) {
        mostrarEstadoOfertas("estadoCuotas", false, "Recalculá las opciones con los datos actuales.");
        return;
    }
    generarPDFPlanCuotas(opcion, contexto);
}

function agregarPlanElegido() {
    const opcion = planCuotasActual();
    if (opcion) agregarPlanCuotas(opcion);
}

function agregarPlanCuotas(opcion) {
    const base = contextoCuotas.get(opcion.id);
    if (!base) {
        mostrarEstadoOfertas("estadoCuotas", false, "Recalculá las opciones con los datos actuales.");
        return;
    }
    Propuestas.agregarOpcion(opcionCompleta(opcion, base));
}

function generarPDFPlanCuotas(opcion, contexto) {
    generarPDFOpcion(opcionCompleta(opcion, contexto));
}

/** Une el contexto capturado y la opción canónica sin derivar ningún monto. */
function opcionCompleta(opcion, contexto) {
    return Object.freeze({
        ...contexto,
        ...opcion,
        deuda: contexto.tipo,
        tipo: contexto.tipo,
        totalConInteres: contexto.totalConInteres,
        saldoTotal: opcion.saldoTotal ?? contexto.totalConInteres,
        productos: Object.freeze({ ...(contexto.productos || {}) })
    });
}

/**
 * El nombre con el que se presenta el operador, para los mensajes de estas dos solapas.
 *
 * Se lee del input de arriba de todo, que es el valor vivo, y se cae a `co_re_operador`
 * en localStorage —la clave donde ese mismo input se persiste— por si el campo todavía
 * no se restauró. Si no hay ninguno de los dos devuelve "", y `PropuestaCore.presentacion`
 * se encarga de cambiar la redacción en vez de dejar un hueco en el saludo.
 */
function nombreOperador() {
    const delInput = ((document.getElementById("inputOperador") || {}).value || "").trim();
    if (delInput) return delInput;
    try {
        return (localStorage.getItem("co_re_operador") || "").trim();
    } catch (e) {
        return "";  // storage bloqueado: se manda la redacción sin nombre
    }
}

/**
 * Mensaje de WhatsApp de UN plan suelto (el elegido en la grilla), sin pasar por el carrito.
 *
 * Recibe la foto inmutable de la opción seleccionada, no valores sueltos de una fila que ya
 * podría haber quedado desactualizada.
 */
function copiarPlan(opcion, btn) {
    const contexto = contextoCuotas.get(opcion.id);
    if (!contexto) return;
    const foto = opcionCompleta(opcion, contexto);
    if (!foto.fechaInicioMoraISO) {
        errorEnCampo(campoVisible("fechaInicioMoraInputCuotas", "fechaInicioMoraInput"), "Completá la fecha de inicio de mora de Emerix y recalculá las opciones antes de copiar el mensaje.");
        return;
    }
    const txt = PropuestaCore.armarMensaje([foto], { nombre: foto.nombre, dni: foto.dni }, { operador: nombreOperador() });

    copiarTexto(txt, btn).then((copiado) => {
        if (copiado && window.CasosRecientes) CasosRecientes.registrarEnvio([foto]);
    });
}

/** Confirmación breve y copia manual si el navegador no permite usar el portapapeles. */
async function copiarTexto(texto, btn) {
    const caja = document.getElementById("copiaManual");
    try {
        await navigator.clipboard.writeText(texto);
    } catch (e) {
        btn.after(caja);
        caja.hidden = false;
        const campo = document.getElementById("textoCopiaManual");
        campo.value = texto;
        campo.focus();
        campo.select();
        return false;
    }
    caja.hidden = true;
    if (!btn.dataset.textoOriginal) btn.dataset.textoOriginal = btn.textContent;
    clearTimeout(btn.copiaTimer);
    btn.textContent = "Copiado";
    btn.copiaTimer = setTimeout(() => {
        btn.textContent = btn.dataset.textoOriginal;
    }, 2000);
    return true;
}

/** 4b. GENERACIÓN DE PDFs **/
const LOGO_B64 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAB9AAAASwCAYAAACjJNG+AAEAAElEQVR4nOzdeZylVXkg/ue9W+29Ao3KJhh2FFQUjEaIwCgun8TEaIKoUVRciJoYjeKMjoqJyxiXxJmJmrgTYmISEQMYjBhwXBj3BHVUjOIPlK2brq6qu57fH5Xz9ntvVzeNdNPdVd/v59Of7q66VX371n3Pe87zPOc5EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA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J0fVNjtZ7voQsbjAeOpTn5r+7//9v7vsut9Zg8Egzc3NpZRSWlhYSIPBIPV6vXTqqaem0UKearEAOye/XrVaLT760Y8Ove474wUveEGqfp/R9xg7lnc2fuITnxh63Xf29V/p+v1+6nQ65dwkpcX5yZYtW9KXv/zldP7556e1a9dGxHDCvfrnPP61Wq2hecSO3sve41QTn9XE3N703vj0pz+d2u320DUz+veVrNPplH+en58v/7ywsJBuv/329J73vCcdf/zx5Roky63w70pesI+ON2NjYzucr4zuOl/qcfl4nT31qzqn/EXe87lIbHuvQ37dRtdyo//+Uq9Zs9mM888/P33lK18p16u9Xq+cS+7KNey+ajAYlPfNbrc79Ll8LZxzzjmpWkyS5ysAd+W5z31uGgwG26xrVtL6ptfrpVtuuSVFbLvu8Gv3/arKidGl5hmj84s8r88ff8xjHpN+9rOflfPm0XvlSpXnDtW19zve8Y59Kiuai4h/+tOflmNS9f+z0rXb7bSwsJC63W7qdrvpZz/7WXrPe96Tjj322KGf8+j56HldPHosVvXxsDtVj5it5gr2pvgM+7BqdVGz2Yx3vOMd2wyg1aBSNdi0qybA1e+zZcuWdNlll6Xf+q3fSnnHew6UjNre+ctLTZK2N7na0xM8v/zanb+2t2DInxutsFzqDJvqdTY5ORlHHHFEvPrVr04bN27cJdf/LzJObNy4Md16663p6KOPTtVddEtN4Nix/P6QQL/35ffomWeeuU1x2koKMP2icjFNtmXLlnTFFVekZzzjGem+973vUKJle7bXzvquFnje4+T3zeh9c29pkX7eeeeVCcNcaJKDf5Loi+NHfj2qf/7+97+fXve616Wjjjpqm3VG9cip0TFgdLy5O3OQfX08qc45l3r/Vz93V99j9LWo/n1HhdLV+W5+7Tds2BBnnHFG+tSnPlX+3AVIt5XX+dUxot/vp69//etpampqm/fy9tbfANlKTqDntUmn00k//OEPUzUpO9o9i11ve2u/PBepdinLm7KKohhKtuS27QceeGBce+21KaVUzqlXutGYRbfbTZdddlnaV+ay+Xn+xm/8xlCe484779wjr+fepvqaXHXVVem//Jf/kqampsprJceQR+fjS83xdxSPht2pGuOGuy0vdvNuiPznPNjlav2UtgbadoVqhXtKizfa/Pc8OM/NzaV2u52uvPLK9MhHPjLl5wbseUsl2lutVszMzMSFF16YfvSjH20TjF8qQFkNzO2q3T//9m//Vp7tmncqVRdC3DUJ9N1ndOJWFNt2emi1WnH11VeX99xdef/d11QDbSmlbeYKefzYtGnT0GNuvvnm9N73vjc9+MEPTqOvPSxX1U5M1bl9rVaLVatWxf/7f/9vKBhUve+ulB24eW7S6/WGAkJ5nKnuJrrxxhvTP/zDP6RDDjlkT/1I2cWq99unPvWp6Rvf+MbQ+yCl4YD46OdWum63m3791399aLeReyuwM57xjGeUY8lKSJpvz49//GNj6D4m/4xy15WiKOIjH/lISikNdW6pvq87nc6Kep9X1xHdbjd95zvf2at2oOfYy+gO6Rynqtfr8YEPfCCltHV8Wilro5S2/fmNxmgvv/zy9OQnP7ns9jn6OgIsS9WAfbXycXS3zOMf//hyAM0WFhbu8eDc7/d3GBBPKaXLLrssPfzhD08RMdQebt26dffmSwUsIU8yqwu+er0erVYrWq1WrF+/Pl71qlelhYWFoUR6p9MZCl6P2lU74D796U8PJXAjQpvJu0EC/d4xWv2Y36MXXHDBUEI4JTvksqXmD9Ud+hs3bkyveMUrUnWucFc7zmE5aTQaMTk5OfT3iIgnPvGJafPmzUvOv1eKnBitzjVmZ2fLMWR+fr4sVvrqV7+aTj755DL4p4h335evhVarVd5/16xZE8997nPTbbfdVv7sq/PU0UKLlWx2djallNJtt92W8k686usKsCMS6Isk0Pd9a9eujWazGX/5l3+ZUtq6U3lhYWGoCK+6Tl3uqtf0YDBIN9xwQ6oeZ7UnLbVhIccu83xww4YNsXnz5pTS1vXRShmn8vx3MBgMFVq32+00NzeXfu3Xfi0deuih5WtXTZzrQAQsa9Xqq+rfIxbPBGi1WnHMMcekW265ZShhvqvOeKlOIvL3X1hYSP1+P33pS19Kz3rWs8rKpnwOe0REbt8O7Hk705L2wAMPjIsvvjjdcccd24wB1d1eu3J3bR5T/vzP/7xsG5UneQLgO0cCfffaXjvfvEv0a1/7WkppeOf5Sll876xOp1O+Nlu2bEl33HFHeutb35ruf//7l3ObqakpRTSsKKNHluR79KpVq8p2k9lod4eVEiSqrmWq42pOmt5+++3pZS97WcrjSP7dPWz5yT/TVqsVJ510Urr88su3mY9Wg4psnWNfcMEF25zhC7AjEuiLJND3PXkNWavVhtaTq1evjk984hNDP998n8zz7JX6Xr/pppvS9PT0XvX+Hj3mJ8di6vV6/PEf/3H53Ld3XO1yV10jDQaD9PGPfzwdffTR24xX1Y5nAMtavnHkga96tkvE4i7vb3zjG6ndbpc3/BxY2lVJ9Ko8yXjLW96S1q5du8PnrsIJ9h5LJUZz0UtOsBdFEUcffXT6yU9+ss0O8+qConqUwz2Vv+9pp52Wms1mGeAz2ds5Eui71+h9rPq+fOYzn1ku1Krnjq6UxdvOBBp6vd7Qa/TVr341HXbYYdstkGk0GuYOrBijY22tVovnPve5Q9fY6L223++vmN3o1cLghYWFNBgMykT6t771raEjYLKxsTH3sGWg1WpFdU4YMXycyuTkZPzX//pfy53n1XasW7Zs2SPv171Jnqdv2bIlfe1rX0v5NbUDHdgZEuiLfvKTnwydDW1+sW9YvXp1RGzduRyxGEdfu3ZtfO9739tmHr0rOrfuK5bqbnXLLbek/JrtLZrN5pLxwHXr1sXmzZvLDoDVddFK2MQwuuN+y5Yt6X3ve1+qzu+mpqaGNjfW63XzP2BlWCrQnHd4v+1tbysD96OT211xA8kBibwL9Tvf+U46/fTTU7UibHsBDmDPGl3kbS85Wp1Q1ev1WLNmTbztbW9LmzZtSt1ud2iR0e/3h9pd3dPxJaXFytEtW7akM888M+XnwM6RQN+9Rhdu+Vo54IAD4rrrrtvmtc6LuJWwgNtRAj1/PI8VP/rRj9IFF1yQRhdzEVuPmYCVJo8v1fPPL7/88vI6Gj0GoXptrRS5mK9amPT+978/bdiwIer1ellYXN1lpABv+cnHDo168pOfnG655ZaUUhoqsFjpqgHlLVu2pLPPPjtFaOEO7BwJ9EWjCXT2HTMzMxGxbSfXX//1X0/tdruMQ62k5PmoPGe69dZb95oEejW2leU4QaPRiMc85jHl884Fk71eb8X8HKubJufn59Pv//7vp4iI6enpu4yn6EQELHuNRmMoqZFvJuecc07qdDpDya28Q2NX6/f76YMf/GDKwYuiKHbYpr1Wq1mkwx621IKvKIqhlu6ji4vq1z360Y8uJ6i5ynNH56LfU1dddVXK58EKgO8cCfR7R3VBUhRFvOQlL0kpDZ9LXE0o744OMPuKvGs2jxnf//7305FHHlm+ftPT09u8vtVxqdFobNNtB5ab3PUlYmt3qaOPPjrddtttO7yuVppqa8aFhYX0/ve/P01MTGy3cHf9+vX37g+S3WapHTP1ej2azebQOnNmZib+/d//feh9wtZz4QeDQfr+97+fBE6BnbWSE+jV/68E+r6neoZ2jidV5wsREe9+97vLn3U1prXS3ut5XXHbbbelNWvW7JGf1/ZU53/VuMDHPvaxcm1QXSOspDVSfp+ed955Q/mZiOHuiXnOnBnLgBWhujul0WjEQQcdFN/5zndSSlt3qOSbRg7c76pdoj/60Y/Si170opTb6VXPaqzu+MjPzQ502LtVk6TVSVa+nqtJ9UMPPTQ++9nPppS2BiWrk9V7ot1uD7V37vf76dOf/nQyhuw8CfR7R/U9ecABB8RXvvKVofdtv98fCtqvtAV4luciORjx7ne/e6iiPRcEbu/v3nusJKPHFfzVX/1VSml4t3UO7uVEWP7YcpeL9aotCl/1qlcNne2Xx+Xq0Q+K75aHarB0fHw8pqamhu4Puaht1apVURRFnHDCCem6667bZfPTfd2dd96ZUhou5jv99NOT4nZgZ0igL7rxxhvFJfZBo+dnj7rf/e4X3/ve97b7c19p8g70vem9nhO/1VjBwQcfHJs3b04pbY1HVuc5KyWJfuedd6a3vOUt5Zwuz4nz3Hn051jdPAWwbFUDQfkmUhRFfPCDH0wppW3O+8g74HbVBOCHP/xheupTn5p29NzyToBRKt1h77C9pGj1Y3nn9+jHIxYnYzmwnyeru2oHek465jFrdnY2Pec5z7FTZidJoO9+1ffi9PR0HHfccanf7w+de179faXvPs/n0b7iFa9I+fWr1+t3+b6qBvYt8ljuql0tJicn44gjjoh8HY22bh8dz1faGNNut9PrXve61Gg0YjRYtFSQ1PixPIx2TIoYvh9Xi7gjFs88/bd/+zdJ9P9UbW3a7/fTO9/5zhTh+gDumgT6Ign0fU/+eU1MTGxTjJcVRRG/93u/V/6cV9rxL3lekP385z9Pq1at2iuOVBsthM3PaWxsLM4777yhjYPVazXPeZa7wWCQPve5z5WdMfLrVT0mLyK22aAgvgcse9UzW/Jk4Hd+53d2WXXVUpOFvOvjBz/4QfqlX/qloVbto21sgeUrjzm5SObCCy9Mg8Fgm+4W1clrHj92Rv66vNuueg7TKaecUhbuVIuHcjKORRLou081GVNN7n7xi19cMRXOd2X0deh2u2kwGKTf/M3fXLLwDthWrVaL17/+9Uue972c5f9ntRtNPpqqOra8+93vLscTxztQle/NuQPBMccck374wx+W75/qtZSvr5Vw/16qAOfnP/95yh2mRufRrVarfC0VsAJPf/rTt1lLrsRE+s9//vOhwiNr5H1f/hkeeuihkdLwsS8rJZE+ei3feuutad26dXv4J7NVq9XapthvfHw8rrjiij30it27Ro8ErMZXf/CDH6SDDjqofJ0yYxMsf8r57kK/349arRYppRgMBhER8drXvjbm5uZ2yfev1+uRUopOpxMREe12O1qtVnz5y1+O0047rbjxxhvjzjvv3CX/FrBvyWNOSikajUa89a1vLV7xileUAex+vx/z8/NRFEV0Op3odDrlRK7b7d7l9+/3+9Hv98tgXQ7orV+/Pt71rnfFIYccUn6vfDxEt9uVQOdekd//+fepqal4xCMekR760IdapMTW+Um/3y8/tmXLlnjCE54Qn/rUp7xAcBdycGgwGMRpp50WrVZr6J64nPV6vWg2m5FSinxE1Pz8fFmwVxRFzM3NxaWXXhq/93u/V+TWkvPz83v6qbMXGE1m5Dnn9ddfXzzrWc+KW2+9NQaDQTSbzej3++X8tNvtrogd2EVRlHOX/BqtWbMmzj333FSv16Pf75dFqbVaLTqdTvR6vYjYufk7AOyLUkpRr9fjZz/7WbzlLW8pC/B6vZ4Y016g0WhEp9Mp52r5HO9Vq1bFscceu4ef3b0jz9tSWqwfrtVq5Zzuoosuip///OcREWUOJ6+bgOVt+a9g76EcWMqD5xvf+MZ0xBFHxPT09C5Z4PZ6vSiKogza1Wq1uOWWW+I3f/M3ixtvvHEoUJUT+dXnBix/vV6vTJC/853vLF7wghdEu92Oer0eExMTsXnz5mi1WmXyfPPmzTuVAGg0GuVkMOt0OtHtduPkk0+Oiy66KEUsnnHZ6/Wi3+/H+Ph4dDqdbc6Ohd0h79bq9XrR6/XiaU972k61I18J6vV6OQ50u93o9XrxvOc9L/7lX/6lWFhY2NNPD/YZRx11VJx88skRsVjIuhLk3a55LdHpdMqPLSwsRFEUccMNN8Rv//ZvFxERmzZtisFgEM5wJiK2SQ6nlMrizs9//vPFa17zmqjVanHnnXdGvV4vk+c5ob4SjP4/m81mnHfeeWUb25RSGQfIzK0BWO7q9XosLCzEn/7pnxYppUgprZi5wd6uWlwcsThX6Xa7ceKJJ6b73e9+e/Kp3atSSkOdJmu1WnziE5+ID3zgA0U1FpofMxpTBZYfCfSdkANJxx13XLrwwgvLRNKu2qGSK5dSSvG9730vjj/++OInP/lJGdSq1+tRr9djMBgYmGEFyYHqfD56o9GIbrcb/+t//a/i9a9/ffR6vWi320NJxoi712J1tMKy1WqV48zTn/70+IM/+IOUu2BMTU3FwsJC1Gq1FZNkYM+qFqq12+14/OMfbwdkRbXl60te8pL4m7/5myJ3sgF2LCeEX/7yl6ccCBkbG1sxBartdrsszm00GmVyc2xsLDZu3BjnnHNOuVM26/V6xhciIsruRxGLc8jcwSAi4r3vfW/x3ve+N1atWhU5ON5sNsuir+Uu/3+zwWAQKaU49thj45BDDkn5Ncgd7nLA2u5zAJazXPgdEXHzzTfHddddV3ZkYc/LyeHRToBPe9rTVswGhrz2GU2O/+mf/mnZXSnPf5vN5jZFpcDyJIG+E/IO9Be96EURsRhcy4mqeyq3RY5Y3DX6tKc9LTZu3Fj+OxFb2yxnRVGsiPZ3sNLloFo+MqJaQPO2t72teMMb3lCOE4PBoByX6vX6To1R1d1kRVGUi5nqDpiLLroojj322NRsNmNubq4s5oHdrdFoRN5JPTY2Fo961KPS/e9//5iYmFgxCa4dGQwGZSHL//yf/zPe8573FLkAJi/qgKXlefS6deviGc94Rnn/Wyn3uG63O1QskI+D2Lx5cxRFEa961aviW9/6VrGwsLBNUFOSj1zcneW5ZPW98drXvrb44Q9/GEVRlIVvK2WHdXXdPhgMoiiK6PV60Wg04glPeEL0+/2yECUXsOTHAsByllIq215fffXVETHcJps9q7o2iFg8guaJT3zinnxK95pqjCnHYRuNRnz5y1+Ob3zjG0U+hic/rjrfk6OB5c0VvhM6nU6ccMIJ6ZxzzimD0rsqid5ut6PRaMTNN98cZ555ZvzgBz8ochvFpXZ45kookwtY/gaDwdBOr2rgsdPpxFve8pbiU5/6VLmLLLeFzOPKXcmTvDyu5XMq8/eIWAySXnrppXGf+9ynbK+Vz0KC3anX6w21EXv9618vcV6RUorJycm47LLL4mUve1mRP3Z3OlDASpUL1I477rjUarWi0WhsEzBaznLyM++yyDuD16xZE1deeWV86EMfKvI8In8u3/eNw4y2Wm00GuXxKo1GI1qtVtx0003x4he/ODqdTkxOTu6y4vN9QXXXUl67N5vNKIoifvu3fzsiFuc4+ZqqHqGwEsYfAFa23J3mG9/4RvkxO3j3vLy7uvqzOPnkk9N+++23B5/Vvae687woijKu8qd/+qexefPmsqNQRJSdu4qiiJxYB5YvK7S7kBNSf/zHfxyrVq0qk1ndbneXLHDHxsbi9ttvj7e85S3x1a9+tZifnx9KzucBvF6vR6PRkDyHFWZhYSEmJiai0WjE/Px81Ov1clwaDAbx5Cc/ufjGN74xFJjMn99ZeUwZHx8vx7hWqxX9fj8ajUYcfvjh8ba3vS3lz/X7fTvQuFfk4wsOP/zwOO2008pd1xbYiwmw22+/PV784hcX+RrudrsxPz+vxTLshEajEY997GPLZHqv1ysTXstd3nGe/695h/CmTZvioosuirm5ufK1GH3sSnh9uGu5jWXE4lw178jp9XplMeY//dM/FR/4wAciYvF6y13WlrtcoDI6ntRqtXjgAx8YD3zgA1O1c1T+XITrC4DlK58tnZOQ3/rWt4Zi3+wd8hEzRVHEIx/5yKFd18tdPt4qYvE9+aMf/Sg+8YlPlJsVarVaWTQasTi/lTyH5U8C/S4sLCzEox/96HTmmWdGxNZEU7PZ3CUJ9H6/H+973/viHe94R5EnE9Wd57kyL7dxrybPd2aHKbBvq9frMT8/X7Z+HAwGZVvrTqcTg8EgzjvvvKHxYGeT2/lx4+Pj5TgTETE3N1cW7kQsjoNPecpT4hWveEWKsLjh3jE2Nhazs7NRr9fj0Y9+dMo7tNz7FrXb7XjWs54VP/rRjyKlVHaoqNVqWrjDTmg0GnH66aeXf68GQ5a70fP61qxZE71eLz7ykY/E5z//+SJicYdsLtytnncN+XzMXGgZsbg2zgn1/L4aGxuLP/uzP4tutxu9Xi/WrFmzYoKMo+v5nCCo1Wrx+Mc/PprN5tC9e6l2oACwnFQLy1qtVlx//fVFnl/aoLHndbvdmJ6eLv/ebDbjhBNOGDq2ZzmrFnP0er3o9Xpx9dVXl2fDR2w9Yje/X3NeSIdOWN4k0GPrbs28Yyvv9M5+67d+q1zU5t/v7s19YWFhyZ3jX/jCF+JNb3pTkSuZUkrbHXhHK75WUis8WKmqgbRer7fNOFCr1eJb3/pW8bSnPS1uu+228mNZfnwef/K40W63h8aaasI87/rN/37+fq973evisY99bKq2uc3tOiO2tphfKRNsdq98NEG/34+zzjorWq1W2Up4pVRAVwMK1bGg2+3G3//938cXvvCFImLr8QvOj4Odd9RRR6UHP/jB5d+Lolgxyas8ttZqtXJN0+/34z3vec/Q4/J4Uh1zV8r4y/bl5HB1F3W32y3fS3ld2+l04jvf+U7x7ne/e8W1Jh8bGyvnx9W5clEU8YQnPCGqRyRELL5+CgSBiCiL5SOWvg+vBNXYRHU3KPu2XJiZ5wj/GcuKCAnIvcXs7Gx5rfV6vTj++OOj2+2uiOuveqRXzgt95jOfWfKI3fy46jwOWL5W1kp2O/JAlwPV+VyLycnJ2LBhQ/zu7/5ujI2NxZYtW8rA/c4mr6s7PKtB7U6nEwsLC/HqV786Nm3aVCai8tfUarUVF2gA7r5utxvj4+NxySWXFBdffHH0er2o1+vR6XSi2+1us8ssJ+Gr56lvT/5erVYrBoNBdLvdeN/73hfr1q0rx7TqYj5PHnM3DbgncjJ4YmIiHvSgB0VElEecrJT3V6vVil6vF91ud6gwpSiKeM1rXlPkopncraZ67AuwfUVRxK/92q+V8/p8/eROLyvB6I6J97///fHDH/5wZQyu7FZFUcTMzEyklKLb7cab3vSm4ic/+UlEKLKMiDj00ENj9erVQ8et5GMkAGC5y2v5drsdP/3pTyUf9yI5iVyr1WLt2rWxYcOGsmvOcje6+agoivjBD36wIv7vwI6t+Axt3m2SF7DV3VsppTj//PPTxMREdDqdclfmYDDY6TOGm81m+f1yVfn8/Hw0m8149atfHddcc01RfR5ZTlgB3JVcpX7hhRcWX/jCF6Ldbker1Ypms1kGKkfbte+MRqMx1HJyfHw87ne/+8XFF1+cer1eNJvN8syfer1ejnHGLnalRz7ykekBD3hA+feV0kY47zpvNBrl/KPX60W/34+Xvexl8YMf/CCKooipqamIiLLwrnocA7C0sbGxePKTnxwRW8/5W2nyPbvf78ftt98e73rXu4qFhQUFvNxjKaWyQHxycjJuu+22uOyyyyLCDp2IiA0bNsT973//VB138nxdgQHA0iSx9n2jnV1TSvHDH/7Qz3YvUj229ld+5VfSqlWrImJlHDGTNyNUd5d/5zvfKbw/gRUfIam2ZK8mu8fHx6PRaMTznve8cidnURTlLrB8JsbOyOcU5z9PTEzEd77znfjzP//zol6vx/T0dHkzykGrlXBzAu6ZXLmbd5y22+34rd/6reL/+//+v/Ix1bGl+uedGb8Gg8GSSfEzzjgjXvjCF6Z8pmVO2I22hId7Ip+R9qxnPav8WL/f3+kCtn1ds9kcmgvkM+A3btwYH/zgB4tarRaNRiO2bNkSEXG35iWw0q1bty6OOOKIsn1kvV4vu7astATyYDCIf/7nf47vfve7Q60L4RdVPQt9bm4uxsbG4kMf+tAOjypbSRqNRpx11llD92wtigGG5WQWy0s1QRkRcfPNN5sb7CXq9frQhsKnP/3p5edW0rWY/6833nhjbNy4MQaDgQJHWOFWVoToLlTP9V1YWIhHPepR6YADDojBYBBTU1NDQbVqYmlHcrA/72xPKcX8/Hz8/u//fnQ6nej3+zE7OxsRw7vOR9u1AozK41FuQdtut+NnP/tZvPSlLy13r+a26qNtaXdmfMmBvZzIzLuGut1uvOY1r4kzzjgjRWw9M31+fj6KonAOM7tE3l191llnle+9/P5aKVqtVnltt1qtmJ+fj7e+9a3R6/XKYxUiFnfT9vv9st2a+QPs2FFHHZVyy/Y8pqyk8SWPHYPBIJrNZnz0ox+NiK3zCbgn+v1+TExMlEVg7XY7vv71rxef/OQn9/Az23s89alPHSoIzHNuhXAALHfV2Pudd965opKze7Nq8X5RFPErv/IrEbH481pJ8YXc1e+b3/zmilkbAjtmJPhP1VbF2XOf+9woiqJc3OabRt6tsjMBpupNZjAYxNjYWLzvfe+Lyy+/vKiee14URZlwyu3k7UIHdqTf78fU1NQ2Z0JfffXVxR/90R9FvV6PycnJciyp1+vlOLczi5RWq1V238i/2u12jI2Nxf777x9/8id/EuvXr492u11OLHMhkEUQu8J973vfWL16dXkvrdVqK6r9a76WclX+T37yk3jzm99c5KNg/n/2zjtOrqr8/59z65TdTS9IL0KUToQA0pQuP6SJiqAUKaEI8kUpotL8AiKgFBHpXaRHpRNKKAEMJUCAUAIhEELqtpm5c9v5/THf5+y5s5tkk93Nzsx93q/XvHZ2ZnZ27p1zz3nOUz4PANW3mTBNk+0HhlkO2223HaIoSiiy0HWUhgCW7rjs6OjAc889J7LZrEq6Y5i+EMexGkvZbFapJP31r39NTRuWZRFFEb7xjW9grbXWSjzOTlqGYZilwwl+jQX51MleSIP9XQ9Q/GPkyJFIk3w7kFTdlFLi9ddfVz6XtJwDhmF6JvW7NAry6JNhHMfYbLPN5K677qokTEqlknLg06Ta2wrLUqkEoOKYK5VKuPXWW+E4DoQQcF0Xtm1DSqkMhjRldjEM0zeo/7kewG5ra8O1116rKn0oQECVqSuy+bRtO5Hg47ou2tvbAQDjx4/HoYceKqMoUs9XByIYpi9sscUWsjrIlSZ1A/1a9X1f9ZDVk2GklErGnSrWGYZZNrvssgtc1wWAhFSh/rORoWTdOI5x/fXXo62tjR2XTL+ht0WjREwA+O9//ysWLFgwmB+tJqAkgi233FJNNqQUxQmoDMMwFfQkfqZx0FuWSClTtbevByg2stFGG0mKTaTlGtRjPUIIfPzxxwiCgBMcGYbhADrQVf1NjjQA2GOPPdDc3KyCTtlsVi3umUwGURT1OtCdzWYBVBaiu+++G9OnTxck3+55XkKGWQihAu7cB4ZhmOVBgWpq+0BOuTiOcdxxx4lPPvkk0WequufUstArfan/MgCViRqGIa644gqMHz9eZjIZCCEQRRFc101VlTAzMBiGgc0331xlQQdBACllYq1uZMrlcqLy3jAMXHfddep5UsWxLCuRsEJ2C8MwS2eLLbaAZVmIokjZ29RqKS32d7lcRhAEuPTSSwVQmWNpz8IwfSEIgoSiQxiGsCwLnZ2dePXVVwf50w0+dJ1tttlmap2npJY0JPAwDMMwjK7GCnABRi1g27YKGK+33noqaT9tvgUpJYQQqv95WvxPDMMsnXTNgj2gB5P0Cs79998f5XI5sYjrvRF7GzzX+5ktWrQIp512mgjDMOGcI8ka6l9KcACKYZjlocut6koanudhwYIFOProowEkq3Z7O7fo85Tep5GwLAtBEOB///d/E+/J8kbMirC0jOYoirDnnnuqpLJsNgshRGrWRtd1E1n5r7/+Ot5//31BSXxA5RxRcAJAIoGGYdKO7uzR2yZtvvnmctSoUQC6kler7zc6Uko4joP33nsPX375JYDKOaL5lmH6ShiGKigshFC/33PPPQCAtrY2AN2VH9JgQ9IxfvOb3wRQsaeLxSKA9FR5MQyzdKIoUonpZMukLYAFVOZG2gul8fgbEfKjV/vTOXmsNiCfgmEYWHfddVVCpK5I2chUV9zPnz8/UeTIMEx6Sb0VEsexChJRb3PLsrDBBhv0S5aRZVkqEH/PPfegUCikrocrwzCDQxRFeOaZZ8Q555wD13VVko7jOP3ioPR9H7ZtY/vtt8cPfvADSY7S6iQhhlkW1RtmkupzXRdrrbUWHMdBHMdq06ZLwzY6umzhWWedBcMw4HkeZ+gzzHLQk17pd6DiGBk/fvxgfayageaWN998U/2elnmVGXjo2iNbk8ZbsVjE1KlTRXt7u1IzIhuAxl8agiQ0H6211lrdZNs5iMAwDMM0KrTW68VjlOTK69/gQ5XXYRhi9dVXT4VNxjAM0xt4NkRyEQeAb3/723LMmDH99v4UiP/nP/+pqsMAlqhhGGZgMQwDUkpcfPHF4vbbb1cSTEKIXqtoLAsKmOdyOVx99dUAKlXCjuNwkhCzXHqqstKl3DbaaCM5atSoHqXD0lKhRRUos2bNwtNPP60OmnsVM8yykVImWpfojrodd9xxMD9aTfHUU08BSM6p7Cxj+gvdOU774dmzZ+PVV19NzTreE3TsG2ywATKZjDpP/WGbMwzDMEw9IKWEYRiq8IID6LUB7QM22mijbq0g0waPSYZhCPaQoCtwbpom4jjGiSee2G/OaXrvl19+GW+88YYAeBJmGGbVQHJnYRjiggsuEF988YWq3iWpyL6+P1AxpkeOHInTTz9dlkolrmJjekX1Jow2aCTVt9NOOwGojDNd3YCCymmANrBTpkxBJpNJnAuGYZZNtTQ0MW7cuMH4ODWH7/uYOnWqALjtA9O/0HiigHAYhqqqSQiBxx57TK31ujpEWvbIZO+0tLRg3XXXlXS+qqvRGYZhGKbRoHWO9v35fB4AJ3DWGuuuu25q7DKGYZjlkfoVSpdHtSwL2WwW/+///b9+Wyio4uWyyy5T8u2GYaiKOoZhmIGCekbHcYxZs2Zhp512EhTgzuVyfX7/OI4RBAEMw0AURTj++OORz+e7VQszTE/o66y+FhPf/va3VWsVoLKeWpaVqkCPEAKe52Hq1KlKwUZXsmEYZunofc+FEHAcB47jYNiwYYP8yWqDTz75BHPmzOlWfc7OMqavUOBcDwiXy2VVbTZt2jR4ngcgmUzXky3QqJAfYNttt1V2DZ0fhmEYhmlE9HWOAugjRowY5E/F6JDtlsb9UlpsUIZhVpzU79CoHzAABEGAjTfeWJqm2W/9ex3HwRdffIEnnnhC0GQcRRFvjhmGGXA8z0MURXBdF47jYNasWfjtb3/bb0FIy7JgGAZ834dpmhg6dCjOPvtsmbYgJ7NyVAfQdSzLwnrrrZcYRxQ4tixLqbs0OkEQIJPJYMaMGXxNMcwKUp2oShWf2Wx2kD5RbfHCCy90a7fCAXSmP6juga4TRRHmzp0rPM9L7IfTtsbRdbbrrrtCCMG+AYZhGCYVVNuZa6+9dqL1EjO4SCmx1lprwbbtbkmOaaEnFbM0HT/DMN3hnRq6HGxxHKuKN6D/pNZffvlldHZ2JhagOI65BzrDMAOKEAKZTAblcllV+vztb38TkyZN6jdHpWmaMAwDHR0dyGazOProo7Huuuv2y3szjU31JkSXfM1ms2hpaUEmk1HPUWJbmirUAGDJkiX48MMP1QGz7cAwy6c6GCWlRBAEGDlypBw6dOjgfKgaIooiPPbYYwAq54bmlbQFMZmBQU/MoPFFKmwAsGDBAixcuDDxGr0Ku9GhcxLHMbbffntYlqWOOy0JggzDMEw6qbY1N9xww0SvbWbwGTdunAS6Emv5u2EYJu2kPoDuOI7qp2oYBjbZZBM4joMwDPvFQS+lxJQpUxDHMXzfh2VZEEIgiiKWcGcYZkCJ4xjlchlAl1yW53k48cQTxaxZs/rlfxSLRViWhaamJsRxjFGjRmHXXXeVXEnDrAj6psy2bbiuqwI6QRBACKEqz9Oi4hJFEWzbxpNPPon58+cDqCQP9Jd9wjCNDCXc6EE7ABgxYgRaWloG62PVDHEc480331TqWBxAZ/obXc0tDEPEcazGV2trKxYsWKCCxXpiXBoCyGTHGIaBddZZR/V/J1U8hmEYhmlEqtsG2baN1VdffRA/EVONEAJrrLGG+l1PcmQYhkkrje+BXg4kPUyLwhZbbKGqw3u7gdf7kep/Q/3P//3vfwugYiAEQcDZWwzDrDL0wIFt25BSYvHixTj11FMRhiGklIlkHgpQ9oYoipDL5VSfJJJzP/3001X/S73/LD0GIHGfSSc0NmgNBipj1PM8DB8+HGPGjEEYhkq9hZLd0jJ26DgfffRRdZ/OUxoSCBimL1DymBACcRzDMAyYponNNttskD9ZbTBv3jx0dnaquUWvGOb5hekPqtsDVDN16tREywDTNBFFUSpUVqjiPIoiBEGADTfcUALpSB5gGGbZ0J5HStnN/k8TpD5Gx07+Bqa+kVImklxHjhyJNddcU9nqzOAjpcSmm266VD9eWgjDEK7rQkrJCglMw6Bfy3oLqTTsv/oKr1DochQZhoExY8aoybG3i0T1ANTfd+rUqVi8eDGAitGnT7psIDAMM9D0NI+VSiU8//zz4n//939VZS8F0aMogmmaKBQKK/XejuNg9dVXx09+8hPpOI4yOMkx6rouAO4hxPTcW4ruZ7NZadt2t/U1bePG8zy8+eabiSo9gJ3sDNNbdFnoOI4TFRVpprOzE+VyuceKEq4yYVYFr7/+erc1PU17Y3JakYoTwzAM00Xa9nxpwXEcpS4XhiG22GILGYYhDMNg+7MGIH/L8OHDE4+lBfKxmKYJy7JQLBYBdPmo6PzwjW/1eHNdF0IkE2PiOIZpmqyQ3QvSs0tdBjSAxo4di9VWWw1CiBVavKsd/BQoF0LgkUceQXt7u3qeA+gMwwwWvu8reciOjg7ccccd4r333gNQmY/K5bJ6Pp/P9+o9ab4jY5MkKI866ii1KOtV7jQH8gLN6NA6TONjyJAhCQMPqIzR6tc1OoVCATNnzhS6ogNnhzJM76GKFurft8kmmwz2R6oJFi1ahGKxqCq60jKnMrXDCy+80M0jq6/5aYAcWiNGjACQHtuGYRiGSSfUikxKCcuysPHGG6u9La+BtYEQIiGrnyb/S/WeiNrtuK6b2E/yjW/1eCuXywk/PN23bZvjk72AzxC6Bs2WW24pafFe0Q08Bdz1bI44jvHKK68A6LlKXcrGX4AYhhk8TNNMtJiQUsL3fViWBdu28dFHH+Hiiy8GZf1SdTipZiwPmveouhzoytrcaqutsPbaayd6YALJlhdMuqE1UErZbV0cPXr0MtfhtDjZOzo6EARBoj8xZ+czTO/QFaaIb3zjG4P1cWqKefPmqfWYss+B9MytzODz+eefq8qetDNy5Ei+9hiGYargebHxiOMYuVwOQMUPz62Vagvyy6y22mqp9DnofqnFixfDtm3EcYxyuczxG6bucRwHlmWpZBAhBFpaWuB5Xiqv9xUl9WVMerX5LrvsAqAyaa5o9oU+mdLfdnZ24tNPPxVAMsBEWU08ATMMM5DQnGMYBhzHged5ALoyfwHg9ttvF4cddpjcYYcdkM1mEcdxQrJpWVDlDN0HoOTgm5qacNhhh8nf//73Qp//6D5XvDFET2vuaqutlngeSJ8TJY5jzJ8/H5lMJtFSgY1bhukd1euTbdtYffXVuc8iKsFLPYmJYVY1pmli7ty52GCDDRKP687LtDBy5Ej2DTAMw2DZawDPkY1BqVRSSoU77rijUklM29pfqxiGgWHDhnW73tLw/ZB6JvlE77vvPvi+L4FKaz0qOGKYesT3fZimqeZf3/exZMkS7LfffmLJkiWD/fFqntQH0GlRME0TEyZMQBAEakBRL+CVZcGCBVi8eLF6r6X9b4ZhmIGmXC4DSCpgOI4D3/fxl7/8BbvvvjvCMITv+yoreEXQ5zP6H0cffTR+//vfQ0oJ27YRBAFs2+b+zcxSoXFEAXQKFqcx2GUYBhYuXKiSTYQQsG2bVRwYppfQfELzSHNzM1zX5TUIwCeffKLu6+s3JTRxog4z0GQyGcyZMwcbbLBBotVCGhy0BF17vU1cZRiGYZh6hnxCALDPPvvIddZZR62Fadzv1yKmaSYCxWmyzUiZkwLp66yzTiIuxPsjpp6pnmPDMITnefA8j/f/vSD1AXTCsiyst956sCyrT4Ftvapl3rx5KBQKkFJ2q7gkJwHDMMxAUr0QkhR0EARKzn3y5Mni5Zdflttuuy0sy1IBOuqHvjTImI7jWBmZlM0GVIKge+21l3zssccEGd303jz/MT1B44T6gVZv1tJWjV4sFpVyhK74wAYuwyyf6gD60KFDAbCDDgBmz56t7uuJSjyvMKsKz/Pw1VdfAUjf2q47o4UQam5iGIZhutD3Puw7aAwoibWlpQX/8z//A6DyPYdhqPxUzOBCPkC953da7DN9DPq+D9d1lZ8zDMNu7SkZpp6ggjaCYpV0n1k2vEKhMklaloWmpqaEpPvKEEWRWmhaW1tVf3WgkskVhmEiy55hGGYgqQ6eU8YvEYYhwjDExIkTMWXKFLS0tMC27V4ZyRSEEEKoOY3mtziOUSqVcOSRR+Kxxx5DFEXIZDLwPC+Recykl6XJ+Ash0NTUpO7rpM3JHkURgiBQ1xQpSeg9ixmG6RldolwIgXw+L1m+vcKCBQsSv9M6zvMKsyowDANBEKj2JGnbE9OcRLZMLpfj1kYMwzBIV7VrGonjGJZlYdNNN5U77bQTAKjgeV8VYJm+YxiGKipMq11C49B13UR7gb4WWzLMYENqsLTvBypzclNTE0ql0iB/uton9QF0ynZbc801kc1mExkZvXGw6Yt8FEXqb4UQeOONNxKOKD2YXi8Oqnw+r5wbetBfSpno684wjUoj9ezW5yCgq9rMcRxMnz5dTJ06VX73u99d4cxKvYpGr5DN5/NYe+21MXz4cCxevBie56kgPs8fDKG3OaEs53w+3+Nr0xb4+uKLLxJBLbrGOAGFYZZNT8k3q622GuI4TqxVjYqezEbzpr5n+fzzz4XruiopxzCMbjYCwwwUcRzDtm3MmjULABLO2jSgX5NCCIwYMSJx/PW+32AYpm9EUaQU3tKGnqBPlZ9EI/hjGh0qlLAsC2EYQrc16bEwDHH88ccnbFUAqRnv5O8AunzsVIg32HGCOI6RyWRSV3muo49DXZEzjeeCaTxofFOb1TAM1RzNLJvUB9Bp4bIsa6Uc83qwiN6PggFffvll/33QQYKC59lsNlH9pvdkZZhGJZ/Po7OzE0B3uUVd6rxeoeOhYNw999yDPffcE6VSCdlstl/+x/rrr4/m5ma0trYijmOVdcyOemZZDhCWcKugb7Dpd153Gab3UE9vKSUcx4Fpmqm9hvR9TmdnZyKJrXqeYZiBRkqZ2mQwWssNw4AQQlU30XMMwzAMU48EQYChQ4eitbUVQgiUy+WEL9kwDGy33XbykEMOgWEYKJfLcF03VdXnaSsIYBiGaQTYQ/1/ZDIZWS2r3hsHmx5QA6AqW+I4TvQXrFcsy1JSzIQQArZt133wkGGWBwXPm5qaUCwWAVSucSllQ4z/6n4n//73v0VbW5vM5XL99j9GjhyJ3XbbTd58880CgKp45wA60xM0Fl3XHeRPMvhQNjo70xlm5dCvHcMwkM1mUxc814+X7odhiLa2tkQAXa944TmHWRVEUYRisYjqtgppSBSrlnDPZrMwDIOVmRiGYTSW1sqLqV0cx0FrayuAru+LfMmmaWLo0KH461//qtZ+13XheR4ymUw3e6ARqVab0cf4YFef6zS6HcYwDLOiNPbq1EuEEMhkMioLHOi9caZLz9LvQCXwPG/evP7/sKsY6tlumiYsy1JSShQ8pM0/3/jWiDcK4nV2dqrqadM0V1jivB4wDAMLFy7ElVde2W/HR5uA4447LvG453kNvzliVgwhujZphmEk5LLSipSyx400O48YZvnocwpdM5lMZrA+Tk1RKpXU3kU/TwyzKpFSolQqJVqUpIXqY9Ur0BmGYRimXvF9H4ZhqGpy2tNnMhlEUYSTTjpJbr755iiXy2r9z2QyCIIgdf4h2p8IUVutCcgeYbuEYRimC65AR2Xhcl13mdlgy/t7/T4F39ra2up+xdF7oFPFqGmaCMOwJnq0MMxAQjJTcRyr/k2607mWDN2VgY6BelU5joMbbrhB/M///I90HKdfAulhGGLrrbfGiBEjsHjxYnbaM8tFCJEaCbflwX3/GKZ/IPUTIB0VrtXHpx8zKerQ4wQpcfE8www0tJ55ntfw12JPVB+zbduJfqi8v2YYhqnA+5/6Qgihik4cx1EB9TiOcdBBB8nf/OY38H0f+Xwe5XIZtm3DMAzVi7fR27jReK6OIdTSGKd4BsMwDNNFulK8loG+cQVWrMJLD7rri5/uoKpXKHjuOE6izzvAATAmHdC4j6JIGfSN0qOp+hiklPjyyy/x7rvv9kvw3DAMdc4222wzScFzlqlkdHpab3l9SaJvZGtpg80wtUpP1wmta2kITlVXj9AxU1smXXWLYQYDIUQqK84I8hnEcQzLsnh/zTAMg2QwkefD+kNKiaamJkRRBN/3Yds24jjG+PHj5bXXXgvHceA4DoIggOu6MAxD+ZzTtMcVQij7p1wuIwxDHu8MwzA1TGOnd/UCygCjgM7KZLzpTm2qzqbe4Y3AkCFDsPnmm8uddtoJTU1NWLBgARzHgWmavMgzDY1lWZg/fz4++eQTPPLII4Jk3cnIrXfoGOhnEATIZrOYMmUKtt566377P1EUYcKECXj66afVfNso8yOz8ugVBfr9pUmXpw19feW1lmFWjJ7UG8jGT8P1tLQqeyEEwjDssdqF511mVUFjryeHcRoUInSEECzhzjAMwzQMQRAAAFzXhRAC2267rXz44YdV1Tmpv9Jr8/k8SqUSstnsYH7sVQb5w4CKn6yzsxOlUgmmaQ56kcnSqs/TZpsxDMNUwwH0/3OqVUsDrah8e09/2wgVqpZloa2tDe+++6446aST5MEHHwzf9+E4DqIoSm3VAJMO6FpubW3FjjvuKGfOnCl83wfQOBKLJN+eyWTgeR5KpRJefvlldZ33hTiOEYYhHMfBeuutB9u24ft+QyQfMH1naZJ8tSZjNlhU2yG8aWWYFUd3BJHNmhbbtSdnV0/SkdXS7bXgwGPSgW5Hp805qzvQLctilRmGYZgeYAn3+qNcLsOyLJTLZRxwwAHymmuuQT6fh2EYKnhOfiZKbs1kMqmxA/Tx7Ps+Ojs7AdTWXr+WPgvDMEwtkPoAOvVE7OzsVJtXKeUKBYfJ8VTtmBsyZIj84osvEisPOfLqJUAQRRFs28bChQtx/PHHi7XWWktOmDABQMXBRkZOEAQJyec09K9h0oGUEs3Nzbjmmmuw9957q4xacvplMhmUy2V1PWezWZRKJViWVfOBYtM01bVbLpfV45MnTxa+70vqRUXX9opK1xuGoeaJjTbaSJ2zejg3zMCjO86rnehpCXAtD112Wbcf2JnEML1Hbx+SFudc9TFSUNw0zcR6D3SvPOfgOTPQ6GsZrW9EWtb/6ms0DMOGSc5lGGbl0dtCpsVm0dHXhTAM4bouSqXSSr1PT4mBaTufKwrtw+n80ZpEkuP0mGmaiON4qfvSoUOHYuLEifKCCy5QvnWyQ3tSWUvT96Lb5NlsFq+//roqZhlsepp/0vTdMAzDLI107FCXAxloulFV3RN9Zcjn890WnHoJnBNSShUw7OzsxPe//30xdepUFIvFhMNDD557ngfLshqiBzzDUGuGrbbaCldddZXM5XIAoCSmPM+DlBKu6wKAckzXgwOa5iLa/BCdnZ2YMmVKojcTsOIbmyAIVAB9nXXWQRiGiTYXDMMwDMMwDMMwDMMwfcU0TViWpZL+l+aP5VvPN6DiG4qiSPl7KXAeRZEKsFNQXC8msywLTU1NGDdunJwyZYo855xz0N7ervxBjaDQ2h9UFwt8+OGHdeE7ZBiGSTOpD6DT4t+TrHBvFrGe5NbosdGjRyuDrSejrR4yuUhaxzAMlMtlzJ8/HwcddJD4/PPP1bkDuvrcAF3yO2npYcM0LkEQwDAMhGGITCaDI488Evvvv78EKoFyfRNARjBl5NZDogxlFOvJQ6Qo8Z///AdAV8Ve9f3eQK8VQmD11VdHS0tL6iR0GYZhGIZhGIZhGIZZPj1VKPeWKIoQhqHy7UopVfI++x96hxACjuMon1Ycxyo4Tr83NzfDtm3EcQzDMOA4DjbccEN57rnnyrfeegvrrbceLMtCS0sL2tvbAXCLEiDpHyNf3KuvvsoBdIZhmBon9RYEBYTa29sFBYR1qZ+VRUqJtddeu5vsjU49BNApMK4v9G1tbdhhhx3Ehx9+mMjspIpzKSXK5XJdHB/DLAtSVjBNE6Zpor29HTfffLOSI9crtHVJ1HrKrtVls/RknzfeeANBEHS7jldEWpIScOh9t9hiCxlFEYQQoF7yDMMwDMMwDMMwDMMwxMr4E8k3Q0FgQpcb59vSb5ZlQUoJ3/cRRZGq5g/DUPXqzmQy6OjoUJLjm2++ufzHP/4hZ8yYgdNOOw22bcN1XcRxjEKhgJaWlh5l3tNI9XnwfR/vvPOO4HPDMAxT26Q+gE7BoPb2djiOowwHCvL0hfXXX18tjj31D6mHRVL//GRMFYtFLFiwAD/5yU/wxhtvqIzOXC6H+fPnQwihDCaGqWeqk19aWlpgWRbuueceOXLkSNWv0LKsRI/ieunvrRvwegW9YRhYuHChoE1SX9DVKcaPH68q9BmGYRiGYRiGYRiGYapZmf7L5L/RK6fpd74t/1btxwrDUPlvbNtGNpvFiBEjcOihh8orrrhCvvbaa/K1117Dvvvuq15P6q6GYSCfz6vHWQGgAo1pwzDw1VdfYdGiRXxuGIZhapzUN6ElA6tUKsH3fdXHuLdBnmUFxjfYYAOYpqnkWOi1elC6HmhubkZHRweiKErI+EybNk38/Oc/l48++ihaWlqQzWYxevRoBEHAEklMw+D7PhzHUdexaZrYeOONcf7558tTTz1VlMvlRKYzZTcbhlHzSSR6GwZdLUNKic7OTixZsgTDhg3rcePamzYU1OuKXrvxxhsD6NpA1fr5YRiGYRiGYRiGYRhm1UO+1t76Tl3XxYgRI9DR0aEC6HEcI5PJwPd9VslcDnrlPrUsXG+99eR2222HzTbbDHvvvTdGjx4NACo5gfzEVFgFQKkNUnEG+3260Mfgu+++O4ifhGEYhuktqQ+gE57nYc6cOdhggw0gpYRt2yvUp7w6gG4YBtZYYw1kMhmUSqWEZJD+N7UeRLcsCx0dHbBtW8k5R1EEwzBgGAbefPNN8Z3vfEc+/vjj+NrXvoYoipTBRYYUw9Qr1M8JAIrFIpqbm1VA/dhjj8W7774rb7zxRlEqlQAk5c3rYXPWUw8meryzsxOtra2Jx/Rj6k2SEcl+0f/ZbLPN1HOmafJGimEYhmEYhmEYhmGYBCvjTznnnHPkQQcdhFGjRqFYLCIIAsRxjGw2qwLCzNIpl8twXRf5fB65XA6O46i2p7rvmh4LggCO46jgued5yGQyqhUiFWzQ72lHL6oTQuCNN94AAKWAW+vxAYZhmLSS+gA6ZcP5vo/Zs2dj3XXXRRiGcF13hQLoPTF06FC4rosgCFQGnr4g1sMCSYaQXmGbz+dRKBTU5//000/FwQcfLJ966ilks9l+6SHPMLUCbQKampoQxzEcx1Ebi9/97nd47rnn5Ntvv60mCrouqLK7lqEANm1sSI7e930Ui0UUi8VuRj7Nib2ZuygDWQiBIAiw4YYbKlUODp4zDMMwDMMwDMMwDNMfnH322WL11VeXP/zhDzFs2DDll6FKdFbJ7B3ky9L9wFQoBnT5iR3HSbT7pEp/3Q9EhRP636cVKkKhn5988gksy6qbFpAMwzBpJd2rF5JZja+++ioMw1D9u3uzuJMhUR0Y930fY8eOxYgRIxJBqqVVfNYyYRiiXC4DqPQzLhQKALqMKs/z8Morr4gdd9wRhUIBYRiq86rLQ9N7eZ6XeI5haplMJgOgcs3SnECtHkaOHImHHnoIzc3NKmHEsiy1YagX6FqkZCK6/+GHHyZ6NFGQvbebH5rjwjCEbduwLEudz3qZ/xiGYRiGYZj+R99Dr0iCJjPwmKapAh+6v4QT5JlGgcY17fFrZf8uhFC+N/0zpgVK2qeKXArQrsjf/+IXvxD33nsvgKQPh55f3n2mMtdXz/f6edSvl+pxSlXr+rglBdO0Q+OMzsWrr76qfHFpus4ZhmHqjdSvYHpf4+eff14ZrH3p0yKEUEG0ddZZR4Zh2G3z2WiLYyaTwZtvvimOO+44SCnR1tam+h8DlfNMWYqUlcgbcKbeMQwD6623Hm655RYJdFVa0zVf7yxcuFDNg9Xz4cpsgGrJOcEwDMMwDMMwTBJKmqXKTQpoOY6jglp841u93sgfpbdtpOpYat3G1C9CCBSLRRx55JHihhtuSCgDClEpYqLvu/rvOIjODDRUqS+EwNy5c/HRRx8JKaVSu2QYhmFqE45koBI8l1LixRdfFABkdSb8ymAYBmzbxi677IInn3wShmEoWRa9Er0RkFKqqvIHHnhAzJ07Vz733HMAKpWntDmJ45j7ojMNR7lcxve//30ccsgh8u677xZUbR0EwWB/tD4zb948pcah965a2fYWpmkm3oNhGIZhGIZhmNpCrz70fV9J9NJ9hqlXwjBUfjnLsiBERT0yiiJWSKwhyNewMj4H+n5PPPFE4TiO/NnPfqZ8GtW+SL2gqi/+X4bpDbof7dZbb0VnZycAKJVXhmEYpjZJfQU6ANUPp729HXPnzk1INveGpb1OCIHvfe97KlubNpskV9cIBhpVodq2Ddd14fs+pkyZIo4++mgsXrxYnVt6LRmojuNwhh1T98RxDNd1YRgGbr/9dkyYMEHS441Qad3a2proX0X09tqt3vgahgHHcRpi7mMYhmEYhmGYRoOS3n3fRxiGyOVyAIBisTjIn4xh+gfDMJDNZlEqleD7vip+YYnp+of8rPl8Hr7v44gjjhDXX3994jVBECSktNkvyawqhKgo3vq+j+uvv16Qf0xXb2UYhmFqj/qP8PQDeqXoe++9h6997WsAsMLV0j0FxTfddFN8/etflzNmzBBAUhpIDyjXK3EcI5fLoVgsqkCb67q48cYbhed58vrrr0c2m1WS1roslu/7KlmBYeoRGte02f773/+OCRMmNEwGaalUUvdXNuhdPS9SBTrDMAzDMAzDMLWHZVkIwxA77rijPOGEE2CaJqIoUgnzDFPPRFGETCaD3/72t5gxY4YgWW+mdljZCnRSAiwUCmoeO+6444QQQh599NEAKj7MIAhUYj/7J5hViWEYmDFjBj755BMAlXgErbEMwzBMbZL6ADplHFqWhSiK8N5772GXXXZZ4ewvMuyqJc1M08QOO+yAGTNmAKhsRilg3whGumVZKBaLyGQySsadju/OO+8Uo0aNkmeddRZGjx6t/oaCjhw8Z+odSggpFArIZDLYeOONcdxxx8krrrhCGIZR9zLuPc1RK5IdS33GKMFASsmZ/QzDMAzDMAxTo+i2+uqrr46DDjoIpmnC931VKccw9YoQAmEYwrIsXHrppQCSLRZ5fNceK9KfPAgC5PN5FAoFhGGI5uZmdHZ24pRTThEA5NFHHw3XdQFAjQOiUVRCmdrGtm1MmjRJrbVxHCsfGwfRGYZhapPUB9ApoEOBorffflstZCsjodKTwfW9730Pt956K8rlcmJBbATjPAzDRPDcdV2Uy2UAQHNzM/7yl7+IIUOGyIkTJ2Ls2LHqPLNhyjQCFBzO5/OIogjt7e14//33G6aHGmVj64H0KIpWSp6eMvtpA7wiG2GGYRiGYRiGYQYe3T6nHtFAV5CR9/FMvUP7UBrrtm0jDMOG2L83Gisz3xQKBeWX7OjoAFDxRRxzzDHCcRy55557YsyYMZBSIggC2LbNcxuzSgiCAL7v46GHHkoUl8RxDNu2eQ5iGIapUVJfCiilVP24pZT48MMPIYTotTTZ8gJAURRhm222QT6fh5Qy0Q+8ESoxDcOA53kQQsCyLHXeHMdRxupFF10krrvuOhSLRRiGoar9G6ECn0k3erY6BdMfeeQR0Sj9i3SVCL2KXP+5IuiOCt6gMgzDMAzDMExtIaVUTnzDMNT+3rIsTn5l6h5q0yilRFNTEwCoQhfen9Y/5LMol8uJ9pE0p51wwgni4YcfVgFLKgzQ/RQMM1DYto3Jkyfj3XffFbTWZrNZmKZZ9+qVDMMwjUz9R3D7AaqeNgwDr732mli8eHGvKyyXZ2SbponRo0djjz32UNYYyRo3QgCZjkFKiTAMldFJG22SezvnnHPEtddeq/4uiiL12iAIumXa6c8zTC1D17Nt23j88ceV9NLKVGkPJnrQnzaeo0ePRhiGMAxDyd1RZmxvHAxRFCWSDFzXRXt7O4DGaGHBMAzDMAzDMI2Gvk8nuWNuxcQ0AjSGDcNAqVRK9NquBf8TBXL1Gz2eNuI4huu6K3Tsuo9BL4qi4GShUMBxxx0nbrzxxoRPQwjRrcgnDEN1P43nn1lxSqUSgMrY0ccf+bvDMMTZZ5+d8L2ReiWvrwzDMLVL6mdo2hACFWOrvb0djz76KPqrf3EYhhBC4Pe//z0Mw4BpmioTUs+IbFR0o/TMM88Uf/zjHxFFERzHSRgIlHHX2dmpfmcjlal1aIwahoEwDPHOO++orHZ9w1UP9HS9jRgxImHc6xvM3lD9+jiOVcISZ/gzDMMwDMMwDMMwDFONEKLffQb0fqeccoq45ZZblEooKWpW+yh1uEKYWR7ZbBadnZ2wLEsp3ZJ/EACmTp2K+fPnCwq0O46jgutcYMIwDFO7pD6ArgfAqN/vjTfeCKCr/29foCrUcePGYZdddpFxHKse4b2Via9ncrkcpJRwXRdRFOHMM88Ut956q6pYByrnqFQqwbIsNDU1IQxDNh6YuqC6R+ALL7zQ7fF6gTaO+kZxjTXWSChm0IaytxvZ6izacrmcyPRnGIZhGIZhGIZhGIYZaMgPWSqVVCU6taogSW3yR1KPdOqP3h/+YabxaWpqQqFQAIBE8LxcLuPqq6/G/PnzAXQV4VAAPQ0FdgzDMPVK6gPoutQ4BXumTZsm5s2b129BMCklPM/D8ccfr96zUXokL49isYimpiaVNGBZFo455hjxwAMPwLZtVaHvum4iqNYoPeKZxobGKMkuvfXWW8KyLMRxXBfXeE8V5RQwN00Tq622GgCoTWNfAt9CCCxZskQF4usxyYBhGIZhGIZhGIZhmIGDfA8DUYUOVIKcURThmGOOEXfccYcKXpqmqSrRqciq3pQFmcGDCsHy+bxKxgAqyrRTpkzBpEmTBABVnU6vtyyLxxnDMEwNwxFKdAWMKMgbBAFef/31fqkQp14mmUwG3/3ud7HBBhuox+shwNYfUKCM5GsA4KijjhJ33303LMtKyLwvWbIEFIBkmHqAgssvv/wyFixYUFcSTD0F0OlzZ7NZDB8+HABUD3Rgxavr6f2EEJg1axaEEJwcwzAMwzAMwzAMwzDMKoMC5dQ6EgCOOeYYccMNNyR8IrpcO/kuOMDJLA+qKqf71DJWSomLLroI5XI54e82DAOWZamYBMMwDFObpD6KQZWQFPQyTROe5+HRRx9N9EfvD1paWnD++eenquxSCIFCoYCmpiYAlZ7z1Gv+6KOPFv/5z39gmqZKVhg2bBiApOHBMLWMlBKGYeCmm26ClBJSSmSz2bqosK7O5qYeYEDlWhwyZIhKEFjW3y0LOg9SSrzxxhtcfc4wDMMwDMMwDMMwzDLp7wp03/eRyWTU767rwvM8TJw4Udxwww1KersnfyQXATC9QS8SozFz33334dlnnxVAZUzT2DJNE2EYJhI2GIZhmNoj9RYABXKopw0tcI899pjo6Ojo8/tTlTn11DnkkEOw4447SiGECto3MnQ+KcPT8zzkcjkAQKFQwPHHHy+ee+45mKapAnekBMAZeEytQ8HltrY2TJo0SdRrdnJPlejDhw+XLS0t6jG9khxAr+cv/e+nTZum+o4xDMMwDMMwDMMwDMOsKjzPw9ChQyGEUL5HwzBw4oknivvvvx/FYlFJuTPMitLZ2an8257nYc6cOTjzzDMFJW7owXL9vp7YwTAMw9QWHECXEpZlwTRNBEGAMAxh2zY++ugj/Oc//+mX/+F5HhzHUcH6I488UlWtNjp0zLZtq0BasVhUz3/++ef43ve+J1555RV1PlzXhe/7Sl6JYWoVyoj+6quvsGjRIti2DcdxEARBXW649EB6c3Mzstmsei6O40TleG8TXPQA+scff5yQq2IYhmEYhmEYhmEYhqmmv/uf27YNAGhtbVX3hRAIggBBEODwww8X99xzD0qlUrfPMBC92JnGo6mpCUEQwDAMOI6D3//+9/jss8/UmKpu5UrKt57nrfLPyjAMw/QOjmAgKaFCwS/btnHVVVehXC4nAkV0f0X6o9MC6TgO4jjG4Ycfjj333FPq1e8EGXHUB6XeofMVBEGPss1CCHieh0MPPVR88MEH6rWO4yQqXPWKVXo8DRX8TO1TLBbx5ptvAqgkjNDcUG0Y1yJ0ferV5UIISCmx1157qfkI6D4n6c8tCyEE2tvbYds2Xn31VUHnhRUmGIZhmIGE1htau8IwVGtcGqi2nSlxLS3Hz9QuNBZJ3lS/Lhth/9sbKDE1LUn1DMP0Hpof+lu+vB7Qk++llMjlcjKO4347D3rFL/lt9JZzADBx4kRx++23q99pju7JL0x/x77JdBIEgfrudV8gjZknnngC999/v9Afqx4rpILAMAzD1C68W0PSkUT3gyDA7Nmzxbx58xBFkVoI4zhGGIa9ro6O4xi2bSsDixxYl1xyCYYMGQLTNFXPZMp8tCwLYRimwsFFG4PZs2dj++23F6+99hps20Zra6vqBwNUgne+76NcLiu1gHoIUDKNTRzHyOVymDx5MoDK9U3jsp4MYSmlmouklHAcB7vuumuf35eu35aWFnz00UcIwzBxjhiGYRhmINFt6bQ5oXUoSAmk+zwwtYEerKgOnKdh/wt0Ja3qyQNpOXaGYZjeMBj2CvkgjzvuOHHttdcq/y99njiOEUVRt/WL/Rvpwfd9VS1u23YiYVePE7z11ls47rjjVGtYLiBhGIapXziAjspCpvf1pftz587FDTfcoGSZ6bWEnr24NKSUiOMYhmGoynYA2GyzzXDqqadKyj6jgLllWanLXqTqg0WLFuGoo47CggULMHToUBSLRViWhWKxqGTwXdeFlBK2bddVgJJpTCiLdPLkyUIIoTZT9bqBovltzJgx2Gqrrfr8fhSUB4CZM2eqx9l5zzAMwww0Swuep2UNWtoxc7UrM9hwoDh5TfL5YBiGqQ0Mw1D+2F/84hfitttug2VZyqdrGAZM04RpmkrJlOfwdOE4DmzbVr4/KvQiqOjrjDPOwGeffaZiAGx/MwzD1C88gyPZ25cqxGlxu/7668X8+fPV85Zlqd7GvTGU9ACSTltbG371q19h9913l0BXMD6TyahAehogo5MM0rfeektMmDBBvPvuu8jlcvA8D5lMBplMRmX50bmiXjEMM5jMnDkTn332mRqP9ZRZSnMNBf+BimG/zTbbyN6qbCwLet8oijB79mwIIeC6LsIwrNskA4ZhGKa+ILWjtNGT5CjLRTO1wLL20GkJROiV55TMn5ZjZxiGWR6DpZpDvsZsNosoinDkkUeqSnSgu1w7VaUz6UBv10gqMlToRc+7rotTTjkFjz32mCDfl65KyzAMw9Qfqfeg9BTEoWAuAHz11Ve46667EEVR4vFyudxrGXfTNOF5nspSA4AhQ4Ygl8vhD3/4A9ZYYw0AFeOrWCwCQGoCTM3Nzep+NpsFAHz22Wc46KCDsGjRImQyGRQKBQBdPeQdx1mhHvQMM1DEcYy7774bQRB0U6Sol+tXV+AgNYg99tij396fEpLef/99AN17PjEMwzDMQFDdoiltjqtqSWySG01Lki5T+5ADOm1US7aTPDDDMAzTM6tqrSAfTqlUUvePP/54cf311wPosqXIpqRqdKC+CimYlUNPQtVl/IHKWm5ZFm699VZceeWVAqjEDeh1abR3GIZhGoXUB9D1BY8MHyllYiN7++23q+C53pO7N5ARlclkACQXXM/zsM022+D888+XLS0tyhDT5eQbnfb29kRSAlA5tzNnzhQHHnggPv74YzQ3N6OjoyOhDGDbNmfpM4OO7/t4+OGHVaU1XbvUG6seoDnHMAxl3G+xxRb9cn2RoocQAm+++aZSnKD/yzAMwzADDVV2kiJK2tCDdUIItSdhmMHEMAylgrS0dguNSnUAXU/CTcPxMwzDLI1qH8SqnhOjKEJTU5O6TwU/p5xyirjmmmsAVPyVJPVePZ8zjY1lWeq7NgwDvu+rvQUFz0844QThuq7yXVuWlZoCOYZhmEYl9QF0CuJUB8B03nvvPXHvvfcC6DKMlibN3hM9bYqLxSIymQx838eRRx6Jo446SuZyORXEoj4paYAcKHrSgpQSU6ZMEUceeSTK5TKam5tVJTpJvrODgRlsFixYgFmzZol6NYYpKUXPoh4zZgzWWmutftkE0nlZsGABZs6cKeh/kMOUYRiGYVYVZD+mgerqewBKajKXyw3Wx2IYBe3/AKQugE7QfKTvgdN0/AzDMEtjMOfCzs5OpY7Z0dGhPs+JJ54obrnlFnz55ZfqMQqecoucdBDHcSKG4LouTNNEZ2cnnn76aZx22mmiWCyiXC4rG4fGMqvNMAzD1C+8wiOZRUbShmT8GIaBcrmM008/XbS2tiZ6l/TGCUcBKlosKZhOzivHcRAEAc4991xss802kt4zCILUZKiFYYgwDJUkfrlcVgkEzz//vNhnn33Q3t6OfD6POI5hWRZM02QDhBl0Zs+ejc7OToRhqALRQP0EiElZgz634zgYN26cHDNmTL9tAIvFIt566y3Mnz9f/Q++dhmGYZhVje70anR6Ok6yS6hPI8MMJoZhJPa6aareq65YjOM4VcfPMAzTWyj5b1WhS7hXB0CBipz7v/71L6W0x21x0oVuu+g+rf/85z845JBDxJIlS+C6LoQQ8H0fpmkqmzxNRXIMwzCNBgfQ0T0TTK9QIWfb3LlzcdtttylDCeh9VqRpmsqw6mnRtG0blmXhqaeewg477CCBiuQ7ZTPqvdaHDBmSeN9GQu9rTokGtm1j8uTJ4oc//CFaW1sT51zP+ASSzkLukc70JzTOaK4gua4XX3xRjTUam4Zh1I0jzLZt1asJqFw3xx9/fEKOrK/kcjlcc801ar6i85WWIAazbEjiX79+DMOA53mD/MlqA72aQe+zVg8JOgwz2FTb3KVSqS7W5v5A3yNUn4d8Pp9IFq62rRttf8HUJr7vY8SIEYl2P2mxDU3TRBRFao9PKmtpOgcMwyydnqTBq9tdNCp0nHRzXbdbq8uBRPcvku9HSpnwYUycOFFcddVVPfoc9Tlc/77SlMRZz5AfT48R6CoDcRyr753s6H//+9845ZRTBBWMUN9z+lv6e12ZtlYRQqjPqbenTIt/nb5//drVvzd9buIb3+rxRujXNyeC9Q4+S70gm82iVCrhiiuuECeffLKUUqJYLCKfz/f5vUk2Pp/PIwxD3HLLLdhjjz0wZ84ctbkOgkAZkm1tbbBtuy4W3/4gCALYto2XXnpJHHvssfKee+5BEASQUsJxHDUBxHGMMAxh27bq58ww/YFepV3tZH7qqacgpUxUceuSTvoCVYuQ05KM+iFDhmC33XaD7/v9IvEqpcSiRYvw9ttvC/ofdF6q2zYw6YQMObq26HcOoFegDHYgOafU+tzCMLUArTu0znV0dPAG8f8YOnQoWltbe3Tm8vzCrCqampp4zwawzcMwDFMnUPHBb3/7W5HL5eRRRx2lkhIpSK7va/UkcVItZGoXvW85tV0lifampiYIIeA4DkqlEkzTxM0334zf/va3YuHChYP8yfsPGsc0fqsVgxoZ/foslUr461//itmzZ6u9JKt4MfUO+VtJ9ToIAnR0dKQqzriysBdpOdi2jVKpBACYNWsWTj/9dFxyySX9Jr9CQXKgMlmvv/76eOKJJ+Tuu+8uPvnkE+RyORSLxUQFWhzHKqjf6FAGXBAEeOCBB8TRRx8t//KXv6CpqQlRFKmF3DAMlcUvpVQ96rlKj+krdO3pldpApa/3Cy+8oAYYBdrrKYCu9ySP4xibbLKJHDp0aL9lR0spMW/ePHzyySfdzoee3c2kk+rrRa+8KhaLg/nRagY9kaU6yYBhmKXT0/yycOFCDqD/H2PHjpWtra0JI1nPRGeYgUYIgeHDh/cYaEgD+rFSj12GYRimgp5AXGtQC8qJEyeKKIrkscceC9/3kc1mEwE48mWappmqIGQ94/s+HMdRBSVSShQKBTQ1NQGoFHhRwsRll12GCy+8UHR2dgKoD//f8qB4Q3WRQ5rGLvl1hRC466678PbbbwsKoLMPk2kEKFiu78GY5cNepOUQBEEiWH355ZeL/fbbT37729/ut/8RRRHiOFaL0hprrIEpU6bIrbbaSixYsABAZRLP5/MoFAqIoigVwXMAiepYIQRuvPFGYVmWvPbaaxNVv1QFDCBxLhmmL/RkNNJ4nDx5MjzPSwT99A1ePTmgoyiCbduYMGECPM9DJpNRP/uCYRiYMWMGoiiCZVlKPUIPbDAMkJzDDcNAuVwe5E9UGzQ3N3eTWmIDl2FWDJJCXbx4sQAgSd0ozYwZMwbvvPMOgC5bm+cWZlUipcSoUaPU72kLpOvH2NbWlopjZhiGqXeoAIr8JSeccIIQQsgjjzxSvUa3M8nGooAcU9tQdXk2mwUApRYbRRHCMITruvA8D4ceeigeeughQd9pc3NzwyTD6ZXnFExOE2EYwnEcZDIZFItFoatmpu1cMI2F3qpaL2ByHCfRyprpGb76e0GpVEoYO+eff75aQPsKTc62bavJ2HVdjBkzBvfdd5/82te+hubmZgCV/mhDhw5Vf5uGKhq9ypwq7//+97+L008/HeVyWV30vu9zNhgzYIRhqAJXNCYffvhhWJaVCLDTGKyXa5OUG0i1Ycstt1RKDn0NnhNPPvmkOm8EJ7gwQPcecRS8MU2TK9D/D1r/CQ5wMUzvoI0hKRIBXX2G2fkBrLbaauo+O3SZwWLUqFHdnDVpWOeqj7G1tTUxVzEMw6SZ6rZ51Y8NJj31sz7ttNPErbfeimKxqOZxep1pmqlP2qwnwjBUwXNdlj0IAriui6eeegp77rknHnjgARHHsfqeG8l3ofvt0miX6IV5+XxeGoYBug12/2q+8a0vN4IS52kP5vs+B897AXuQlgMFkaSUsG0bcRzjiSeeENdee22/BMlIOpmggWxZFnbaaSdMmjRJ6sZia2sr8vm86pmeBvQAerlcRiaTwZ/+9Cdx1VVXgeRyMpmMmhDo9Wk5P8zAQdeePpZs24bv+5g+fXoiS4sCz0D9VJ9TfyOg0n9x/PjxMAyj3xQupJR48cUX1f8iY5R7qzAEJUFVs3jx4kH4NLWFlBItLS2JFi5SpqMyj2H6A70PJVBZ5/TEzDSzzjrrAOiuasHzC7MqoHE2duzY1Ca0VO/vGYZhmPogk8moIKPruigWi5g4caK48cYblbKfXlxB6PYWU5tQT+AgCDBy5EgAle+tXC7jr3/9Kw488EAxZcoUYRiGkuwnlYF6KaJZFkIIlMvlhL+uXnyb/QXtE6lgT+8Jzze+1fONxreuiEItIylxiFk66dyxrgCe56mBRPLDpmniN7/5jSDpw75AQaVyuYxyuaycfeVyGVEU4Vvf+hb+/e9/S6BSiSaEQKFQUFU0acAwDGWMxHGMIAhgGAZ+//vfi6uvvhrz5s0D0L3qlyYIhukrlDVMwb7Zs2dj7ty5CS+z3mogjuO6MaCpt/u4cePkBhtsAKD/Kuhfe+01fPrpp0Kv0q+1LHJmcNGNN/oZBAG+/PLLwfxYNYEQAi0tLVy1wDB9QA+id3Z2Yv78+YP8iWqD9dZbr1vPc5YXZVYllmVhzJgxAJJ7tjSMweqeg0uWLFH303D8DMMwvUWfE2vBv2fbNjzPU0EHajtmGAbOOussceONN2Lu3LkAKp/X9311n+f32kcIAdu2Ydu2+m5fffVVHHjggTjrrLMEybRTcRcFV0kCud4RQsDzPFVRn7YkxyiKEgqjYRiqc8DXL9MIUAtpGs9UPOd53mB+rLogXbPhSkIDiYJKURTB8zycddZZfX5vqvZ0XReu68KyLNVTxzRNxHGM7bbbDk899ZS0bTtheLmu2+f/X+tYlpW4kOn8SCnpOxDPPvusypCjADvAMtFM3yGnMl2LxAcffKAqZKnynDZHpFpRD8amaZrKMDz00ENBcwypbfSVJ598Ep7nqQBgEAR1k1jArBr0jYh+zSxatGgwPk7NQbYAB7YYZsWgtVnfIJbLZSxYsGAwP1bNsNpqq6m1Wc9I53mGWRUIIWBZFoYMGQKgMgbJ8ZymMUiO92KxmEhkYRiGYWoTWquKxaLyN9q2rQqdJk6cKP71r3+pimTd91ELCQDM8qH1uFQq4ZJLLsEBBxwgnn76adHR0aHsF+oPTr/7vt8Q6zfZYOSDp17oQDrGr/4dOo6DIAi67Sn5xrd6vekxRCG6knlzuVwqru++Uv8z/CqABpKeUeb7Pv7zn/+IM888Uz1PAbQVRZdKEEIkAr9Uff3d734X1113nZJzF0J0W6Tpb+k1jbCA0zmv/qlf3Mccc4y49tprVXYYSWw3wvEPNmQ8Vst+0FiPokhlZhLlcrkhsi+ByjVEx0JGchRFuPPOO9V1Vn3dUwbXys4HqxKSFstkMjj22GPheR6EEIlMy2VBVfdSSpXJRpTLZfzrX/+C4zjwfV8lFlD/KF6gGf36ApCovpo9e7Z6XJe/i6KomxxeI/O1r30NmUwmoWrByWEMs3xoDaa1G6g4ON94443B/Fg1w5gxY5TspN5eJU3zKzN4xHGM7bffXgpRaSFA+9002YbUToJUd3QZWIZh0k31vpog/0OjQ8cex3GipWYtoH8OvR867Wkty8IJJ5wgrrzySqU2SkVQ+venf79SSm5x10uqz1NP46L63Oqvqb6uenrO933cd9992H333XHGGWeIL7/8UvnsKeFP95PSd98IUud0PkhFgY5Jr8xuZCjOAlTOBSVH0HODLcHNN7715abHbvT9BilOMMuGI4x95MYbbxRPP/00ACRkVjs7OyFl3408ko33PA8HHXQQbrzxRpnP51WlaBzHicWcJnWgMRbw3tDZ2YmTTz5Z/POf/wQAJaEDYJVORo14IyOpeixRAMc0TbiuC9/31WRMSgqNgmVZ6vjJOH744YdFI1xfvu/DNE2sttpqaGlpURvU3n5/1ck+RLlcRkdHB7766iuhJ1sQjXDumIFDyorcHY0Z0zTVnES/p4WmpiYMGzYMQFdAMAzDVGxgGaY/0G3xKIrwxRdfDOKnqR2ampowZMiQbj0bLcvi+YUZcAzDwLhx45DJZBLjTUqZigCybtPYto1FixYtNWDGMAzD1A9hGMJ1XZx22mnisssuQ3t7u3rO8zxVkKGvA0II5d9llo3uc6dzSetntZIL+cv1whchRMLO0APypVIJkydPxhFHHIEf/vCHYtq0acJ1XQghUCqVlI85DVDLK32MpgW9aFEfK3x9Mky6aZwo1yCxcOFC/PjHPxYzZ86ULS0tygmVy+X6ZZEhA4GC5IcddhjK5bL8xS9+IShYHgSBkmImB7vjOKmo1HNdF+VyGY7j4LDDDhPFYlEedthhAIC2tjbVm4hZOahCVEqpjPowDFVVMQAMGzZM9fyhLNsgCBDHcd23GaDjieMYUko4joMXX3wxsRGqdxzHwSabbCIpeE5QZczyqJYyAioO+NmzZyf6WFdXEetVgUw6WVYGeKFQQKFQQEtLC4CuDQyNsd6Oz3pGSgnXdbHpppvKDz/8UABd1bRcpcYwy6d6nYnjGO+9914iQTCtjBw5UtnIPa3PPL8wA0kcx/jWt74FILmeU6Veo0OqcVJWqu+/+uqrdE9IDMMwDYJhGEr++vTTTxdNTU1y4sSJSvWvGlL+43ZdvUcv9ump8IPaBtJaS3YGBcDL5bKygcnmeOWVV3DSSSdhxowZghQlqY0jvaYeFCb7Ch3rBx98ACAZTE4LemEQ7SP1QkWGYdIJB9D7iBACCxcuxPe//3288MILCMMQnuehqakJvu/3OUutOuPLtm1MnDgRxWJRnnHGGSIMQ1UVS8EF13VTI8NIVc90fo499lgxceJEVZlPxg+zcuiGAgVI4zhWhujUqVPlN77xDQwZMiTRPkDPDK1n6NhJusc0TTz22GPIZrPwPK8hjKhSqYQdd9wRQNJA7G0LBHL+UVAPqGw2nnrqqUTvJP11eiYww/R0HbW3t4uOjg7Z3Nysxo7uWGiEa2950Fy755574oEHHlBOAD3DnmGYpdPTOvPhhx92q7pOI0OGDMGwYcPkl19+KTzPg2EYcBwHnuelYv/ADC62bWPLLbcEUAkeUDC5WuK2kaHEwDAMsWjRIvUY7bUYhmHSTj2vCbZtI45jnHDCCaJYLMrjjjsOTU1NALongqdhX9tfUFX5shIOdL8k/U7yxWEYqu9h/vz5ePbZZ3HNNdfgueeeE1QkRL4rKkgzDEP5Pxt9fZZSwjRNvPfeewC6gsn1eh2uDPqxUhEZB9AZhmEJ9z5CgcJXXnlFHHHEERBCoKmpCYVCoV+CiEIIJSujy8v8z//8D8444wxJAXr6SQtcFEUNE8RcFo7joLm5GeVyWVXpx3GMlpYWDp73A3rwnIxVoDK+RowYgc022wxDhgwBgEQiR7FYbAgHrGmaKghMBvWMGTNQKpUaovqVjmHnnXcGgERla2+NZHoPmp/K5TLiOMaDDz4IoEsOlgxPXVKLYYCusaCPic7OTnieByGEmlv0jUsjXH/Lg4Llu+66ayJ4DvD1wzC9ofo6MQwD8+bNE3r/r7RiGAa22247ZeM0ukOQqS2GDh2KddZZB0DXep6mMagf6/vvv49CoQAAib0WwzAMU3/QHK77bn/1q1+J2267TQVg9XYllmWlYl/bX9CeWPdVUaCb7H69RznQpZiYyWSQz+fheR7OPfdcjBkzRvzoRz8S06ZNE0BXhblhGMhmsyD59jiOlcJmGjAMAx999FG3x9Pif9DHFqkhMgzDcAC9j/i+D8uyEIYhbr31VnH++ecDQLeebn2BFqpyuazuR1GEP/zhD/jVr34lm5ub4fu+CnyRMywN1TW+76Ojo0NVBJPx2d7enqoeNQNJdXYnnePttttOkvSR7ow2TRO5XK5hNgL6OHIcB9OnTxdAYzj6oijC2LFjMW7cOABY4eC2/jpdfWD27Nl4++231XnioB+zNKp7nxLFYhGtra2J1+qB9rRkQUdRhPXXXx9rrLEGwjBUWfBpOX6G6Qs9rTkdHR1YsmTJIHya2kJKiQMOOAAAlKRouVxuGNuNqW3Gjh0rddl2IB2JcQSt4aZp4rnnnks81lsFKIZhmEZFl42ubhVXDzQ3NwOo7OPy+TyEEPjlL38p/vznPyOOYxU0p1aJBPtKVgyScqd2phTsdhwHhmGoinPDMPDuu+/iiiuuwM4774yRI0eK8847T1iWBdd1VRIbKd4BFZVG8r9blpUK3zohpcTnn38uKK6gP54G9Llm5MiRapwxDJNueIfWR6hHNFCZaP/whz+Im2++OZFx2FdI4q2pqUllKlIl3h/+8Af89Kc/la7rJvrA5HK51FRgu66LUqmkEgh0g5XpO7qUoL6B2W+//dRrXNdVigeUoUnXRT2j93QPwxAfffQRZs2ahVwu1xABdAD4/ve/L/U+03q/++WhX2O0qTAMA88//zyKxSIAdMv+TVPwk1k+Swugl8tllflsWVai11maNjB0XW233XbqoPn6YZjl05PySRzH8H0f8+bNG+RPVxtsvfXWGDFihLLXqCKKA3jMQLP55punqiVLNfo6/tRTTyUS43iNZxiGqW86OjqUb6xQKCh1kV//+tfi5ptvxueffw4ASmmNnuf5f/n0VFlOFItFGIaBhQsXYv78+Vi0aBHuuusufPvb38Ymm2wifvnLX4qpU6cK8mdSO1RdCUdXB8hms3AcR72upx72jUgcx1i0aBE6OzsTj6dlfJJdGscxRo0apR7j/RHDpBueAfoJ0zRVn5tf/OIXYvLkyf0SRA/DEI7jwDRNdHR0KGe6Lq19+eWX4+ijj5ZkpIVhqIyHRsdxHJTLZTiOo3padnR0wHVdDqD3A9XBc6CrL852222nDEwy+snxatt2Q2RpUvDctm0YhoHbbrsNAFRwuN4xTRN77723+l0IoaSrevv3hGEYkFIiDEM8//zz6jF6X3ptGh2lzIpBc82HH34IoGsc6QoJaRhHYRiqzf348eMT11Aajp9h+oNqxYYwDLF48eJB/ES1gRACLS0t2HjjjWUYhkqmEkhXJTAzOGy99daqB2l1z++0rG+0T50+fbrQpdvTcvwMwzC9od6CduQDC4JA2VNU5AQAEydOFP/617/U87Ztpy5BvL/Qx0Z7ezs+//xzXHzxxTj11FOx6667YsMNNxSHH364eOmll9QLwzBEZ2en+k5I/p0q2PVij1KppJRehRCorshuVMjH63meslXSWAQTx7EqzgNYIYhh0g7PAH2EgtZSSvi+D9M0USgUcNxxx4lHH30UQFLeWg/q9qYHox6E1CdvXaLGdV1ceOGF+MEPfiAty+oWbNB7oTeaU4yCffSTqmi4v2X/oAdqKOsuiiIMHz4cY8aMSfQgMgyj4cYXVWOT4XzttdcKoL7aI1R/JzQfGIaBlpYWbL/99ko1AKioCQRB0CsDWXd4lstlCCFQLpfx+uuvw7KshDNQn/t4g8gQPSk50PggWVOgq48cJfCkAaq8tywL3/nOd9Q1xBUKDNN7qqt6pJR4++23E+sePU40isLM8vB9HzvvvLOSuZRSwnGcflXRYtKJrkqkQ22RDjjgAKWURgmYRCMoWPUGIQQWLlyIOXPmQAgB13XV44ON/r1V95rl+YGpd/TqQl11rZb2p/p1Rtdf2opDyH7LZrM19d0sD30N04OPun/y5JNPFpdeeqmyN/VWlARVQ9P9NM29dNz6Mfu+D9/3MWfOHHz00Ud49dVXcf/99+Oss87CLrvsgg022EBstNFG4qyzzhJ33HGHeOeddwRJs+vvScRx3O27WtpcoH8XaYDskXfffRemaaoimbRA161lWdhkk03UtZmmc8AwTHfqJwpUo5AhlMvl0NnZqbLXvvjiCxx33HFi2LBhcscddwRQyWDLZrPwfR+O46iFqS/QBjefz+Omm24CAPnPf/5TAMnqNcK2bbUgGIaRGich0zcoG5MMx2222Ubm8/lB/lQDjxACQRDAcRzMmDEDbW1tAOrLeKq+3qkPVBzHWGeddWQmk+nm4NSTbpaFaZpqznNdVzngP/nkE1FP54ipTd58803R0dEhm5ub4ThOQsa9FhzMAw0lnliWhfXXXx8jR47EokWLYFlWqpwoDLOy6LYLzRnlchnTpk1TQTtq1aJXnaRhfgEqwcxtttlGJeOWy2VEUcSVUEyfIRuQFMKCIFBjbNttt5UjRoxQUqjVjum0JMkZhoEPP/wQ2WwWxWIR5XJZ2dWDjWEYsCxLJev7vg9K0u/tHoFhahXaB/u+r6qAyRawLIsLMZgBhfyvF154ochms/K4445DNpsFAOWnIcge1XtzNzpU5W3bNmzbxoMPPoi77roLM2bMgOd5QkqJL7/8EkEQII5jNDU1IQxDeJ6HfD4PPWjOrBz0HVCrAaDyfZAyZ6OjJ11vscUWiYA6+zgZJr1wAL2PkAGuG9pk3MybNw+HHHKIuPPOO+W2226rDCMyzIUQKhN/ZaHgFTkbrrnmGrS3t8tnn31WFItFZaANHToUra2tKrsxbVl0zMqhO5T1APp+++2nxnOjQ8f8+uuvJ+TN6yEBRf+MuiFIVfXbbLONcmBWS1aRI2F5VAcdXnrpJSxZsmSAjohJEwsXLsTcuXOx0UYbAYAK7KQFkpaTUmL48OE4/fTT5dlnny04eM4wy4fUKvQkMgqYv/jiiyKOY2maJoIgSPRIT0vwjth8882RyWSUsyyKIjiOs0LtXBimJ0zThO/76roql8uwLAv77rsvcrmcel11X8m0BAkA4KOPPup27LUQQNcdxHrwvBYrdRlmRYmiCLZtI5PJJFpIkJQzUzvoSY2NktxHx9HZ2YlTTz1VOI4jjz76aJXAUU1vfTKNAvmmPM+DEAL7778/HnroIbz33nuC1iEpJbLZLEqlUqJPNwfP+47uP/z0008T4y8tfhi94nzDDTdUY60R5h+GYVae9KzEAwRNrkEQqIAiyR9bloUvvvgCBxxwgGhra1PSO4ZhwHGcPgfP6f9TP2bTNJHL5XD//fdju+22k3Ecq//R2tqqXqMbHgyzLPQNC1BxmOTzeey2226D+bFWKY7jIAxDvPbaa+oxSkKpF6o3nHR/t912U5W9euBcf82y0Cv3gMq5uuaaa/r74zMpZvr06cqRS06Ferr2+gM63pNPPhktLS0A0lOhxzB9QV/H9LVqzpw5+OSTT9Tj1a9Nk308atQo7LnnnokD5uA501eoQonWL7rOMpkMvvOd7wDokuelvSmRlusvDEPMmjVLOfxrqX0C+TEo2Z++H5K4pWpIvvGtHm+6bDuppwGVeYrt69qhUYN1evGTaZo48cQTxR//+Ee1XlZLi1e3wmt04jhGqVRSCS5BEODqq6/Gj370I6kXgZVKJXVNAxXZcbrPrDxUbAMAn3zyiRp7YRjWVRvLlUVPKDaMStzma1/7mnqMYZj0witMH6FKDaCyiOvZSmT4FItFbLrppuKNN95QhlGxWOy3CZiy+Cmb1nEc3Hzzzfje974nfd/H8OHD1WupvzHQuEYp0//oY2XDDTeU66yzTqqCWJZl4cUXX0zIaNUDuuNSr0QPwxDNzc3YYYcdAHQZg/r33BsHgu7kjKIIHR0deOSRRwRVqjBMX3n++edhGIYK6NSKvOmqgOQlqYrPdV1sv/32sjrYwDBMd/SqMrpPdjIATJ06FUDXWqcrXKQhgEd7lEwmg1NPPRWWZcG2bQ4eMP1CEARqrc5kMkomefTo0Rg3bpwKnut2Z3W7hUZGSgnLsvDqq68metzWCoZhIAzDxGejOcMwuhLx+ca3erwBXdXm2Ww2UYleS9chk6xAbxRo7OnJSeedd5648sorlYS7bsPqAXcav42MEEIVplESV3NzM26++WYcdNBBEqgk6ennyDAMlMtlvn77ASml2hO99957at+UluRaShLQr7s11lhDsu+FYRieBfpI9eafMlepJzAFrhYsWIAf//jHgqrF8/l8vzqpKGBPRsPqq6+OW265BePHj5eLFy9WPWSKxaIy1HgRYHqLLt3z7W9/Wz3W6JDD3fM8TJ8+XdSrc13/vOT4mjBhghw7dmy351cE0zQTDrXp06cjCALuDcT0G9OnT+/RkVBv1+DKoGfVO46DcrmMn/3sZ6qfLMMwS0e3cckZpD/33HPPqfZLUiZ7nzeas7Yn6PxIKbHzzjtjgw02kHrQk2H6iuu6ACrVPIZRkSY/6qij5JAhQyCEgGmaiaSVNOwrCCEEoijC1KlTBSXih2FYMwks+hxISbGWZcGyLOVY5xvf6vVG7SSEEDAMA57nKZ9eGvYXzOAiZUV+3Pd9BEGAXC6HKIrw61//Wlx++eWQUiplFlL9IIRofPuUjtHzPARBoAK3Ukrcd999OPDAA2UYhur6jeM40RaG6RtCVHwulmXho48+UgOOpPUbHcuyEn4W27axwQYbpMpGZRimZziC2g+Uy2WYpqkq0SmrkLLggiCAlBIfffQRxo8fLz7++ONEr5b+QEqpAvYkBTdq1Chcf/31ahGgTL609K5m+g9dqnuXXXYBgFRI+JBhfs8996jWDED9JQ/on5eOYd999wXQVQVT/breOtH1YOZzzz2n3osdEEx/8PHHH4vOzk7Ytt2jokKjY1mWWtNd18Xuu++Obbfdli8uhukltCZRwDiKIsRxjNdff13J9JGMNDnP05BgSsdIc+n3v/999VytBPGY+kbfJ1iWhZaWFlCfVx2qCqV9Rlp4/vnnsWTJksRjtTL36AoVQgh0dnamxu5iGh+qqGxvb1f3AV77apVGWxeq97Fki7a0tOCMM84Q1113HT777DP1vC7tngYooY4CtrZtI4oi9ft1112Hgw8+WOrno7Ozs2bWz3qH5kEhBNra2vDhhx8C6CrCSQO0H6QxtuOOOw7yJ2IYphZo/AjYAGNZlpLaoey4TCajpFepgoxe88knn+CII47Avffei6ampj7/f+pFYlkWyuUyXNdFPp8HUJHP23LLLXHWWWfJyy67TLS3twMACoWCyiBnmBXBNE1svPHGKBaLqcj0JIfeX//618Smul42MLrcNRmCdEzbbrut6u2jG4krkhhBcw7JPL7zzjtqrquXc8TULrZtY+7cuZg1axY222wzNX6FEKlwclHiEjkMwjDEkCFDcMYZZ+DQQw8FKdowDNMdcvKQnU4Bclqb5s6dK3zfl7otLKVEGIYJh3ojQ2u47/v44Q9/iL/+9a8oFAq8P2D6BUr+yufzKBQKOPbYY+Xo0aOVIoRega47vum5RiYIAjz88MMAKrKomUxGVdvVAnT+Pc/Dgw8+KDo6OuS8efPQ0tKSGhlXpvExDAMvv/yy0FswchU6M9CQ3DjtZ8mfS77aiRMnissvv1xOnDgxUfikK0I2MkJUFFrCMFQFavo1OmLECPzjH/+AlFLed999wnEctY7y3rjvkBoHrfUvvPAC1l57bTiO03DJLD3h+z5oTNH422GHHVRhFe+RGIZhBghaZMgZR5PwZpttJr/66isZBIGUUspyuSyJMAyllFI91xfK5bKcNWuWJKNDl4SthwVQd2LqBqN+HLphSecXqI/j6y2kLgCs+uNyHEd9D2PHjkUcx9L3/T6PzXrh888/ly0tLepc1KNTT+9J7jgOhg4dii+//LJfzg/NV1JKufbaa6v/lxZ05++dd96pzkUcx706f8cff7zU34fkBZkuzj77bDXO4jiWURT1y9itdfRri36P41gWi0W5zTbbSCC5NgBd62GarkGGWRlM08QzzzzT7brzPC8VcwzNL/r+Y99995W6Ha3PLTynMCuKYRhKxt1xHDz++OOp2j9Ur+F07HEcy46ODrnRRhsBgJLqpfsMwzBbbbWVLBQKUkqpbJLe7i0bBTregw46SKZpb0yJ0+eee646F57nSSkr6wqNhzAME+tMqVRahd/O4BJFkVy8eLHcb7/91H4Y6NoHk3oKtWoAkJrk2P6C7JHvf//7Mo7jbjZNI0PXG81BnZ2dcs8995TV58ayLBV/oDHIMEzjwt6QVYz8v4zWGTNmiGOPPVb+7W9/w5AhQ1TvmyAIkMlkEEVRvzirKFg2btw4OWPGDFEt5SxrPMNW76Vc3f82jmOsscYa2GSTTaTjOKq/u94Pp94xTVNl/9FxzZ8/H2+88YZYFd+f67qqR6ht29hwww3lk08+iTAMEYZhwxsKQRDgs88+U44tvepCr+6uB2is+L6PHXfcUfaHAgbQZUDOmDEDc+fOBdCljMG90Jm+0tTUhLvuukv89re/lTS/B0EA27YbPtHANE1VbUBVMUDFOXDmmWfiZz/7mWoHI4SA4zgolUp87TFML4iiCPfccw922WUXZVNGUdTwdg1B9qXjOOrYL7nkEjzzzDMIwxBxHCObzcLzPFUJxDC9hfZhpHKw1VZbye222w62badGxaq6UpCc93EcY/HixVi0aBEAJJSi6O8aYQ/LMAzDrDie58F1XVxyySXC9335u9/9Timckt+lUCggm83CMAy1L85kMomq2UYmiiIMGzYMDz30EP7f//t/8vHHHxeGYaBUKsE0TSWLr/ukgiBAU1NTv7dSbTR0G8RxHEyePFkUCgWZlh7oQFcwnK65fD6PH//4x3jmmWfg+77aL5KfnNSA680/zDDMisEB9AGmOsAZBIGS/pg0aZIoFApy0qRJanE3TRNBECQc531lyJAh2GabbTBjxgz1WD0Ez4HuEpxAxQFBRtHtt98ux48fj+bmZniep84Zvb7eAyyWZSGOYyVdXCwW8ac//QkzZsxYJRJ6ZBSQjM3UqVPFPvvsAyGEMtIbGRpr+tijXuj1ZBzR+CH22WeffmkhAXRJbd5yyy0J6cl6mF+Y2sf3fXzyySd49913sdVWWyGOYxXwqff5vTfQdaSrroRhiAMOOAA/+clP5HXXXSeASlC9WCzCdV1lQ9TTHMUwg8H9998vLrvsMmmaJhzHUddMWiSk9Woc27Yxbtw47LfffvLOO+8UuVxOtXwiZ5puA/EazywLWqOHDRuGxYsX4+abb0ZzczMApCJ4ru/h9fs0t7z99ttobW1VPUWllErKNw0SvQzDML2F1NnSZHeQD+5Pf/qTcF1Xnn322cpPbNu2atkp/681H60zaQieA0gk1E+aNAl77723nDJlipBSwvd9CCGQy+VQKpWUn11KycHzXkAtHckeKRQKmDFjBiZMmJCK/ZE+XvRj3XvvvTFkyBAUCgUUi0VV8EitLAGw74VhGhwOoK8i9MBSHMdwXRdxHOPpp58Whx56qLz99tuVXI9t2/0WPKf32XDDDVV1dhRFiT6QtQwZy3qghD73iBEjMG7cOOWIofOnB9HrHTJSaCy4rouZM2cqw3BVbCSoSokSP+j8U8VSI0Obl1wupyrUgPoLDutBOMdxsNtuu/Xbe/u+Dykl7r//fkFBO3KyM0xfsG1bzT1PP/00tthiCwRB0E22vFGhDRyQbN3heR6amppw8skn48knn8Qnn3yCUqkEoGvOYhhm+bS2tuKpp57Cvvvuq3otpiWARcHzzs5OlVBXLBbxq1/9Cg8++GCiegdAol81w/SWxYsX4/DDD1dy5aVSKdF6q1HR9wn6fELX0EMPPYQwDJVzVn99ve0xGIZhmP7FsixYlgXP83DhhReKMAzlb3/7WziOk0iApCBfHMeJfWOjQ8lndMyPPfYY9t9/f/nvf/9b0DkoFAoAKusu2fiN7rvsL8jnGQQBhgwZgvfffx8TJkxIxT6A7DLf91UlehAEGDVqFPbaay95++23CxpTNNbIZ8/ji2Eam8b3EA0yevAT6OrRXS6X1aT70EMPiSOOOCIx6fa3846C5/UGfWa92pCqnrfddls5duxYmKaZCBroQd56h+TqgYoT0/M8vPrqqwJYNf0oXddV/yeOY8RxjCFDhgBIj4NHCIFisYhSqaTGGVXg1wt0PQghsMEGG8hx48b123tns1l89NFHmDt3LqIoQjab5eA50y/oyg9PP/206qealiCxXnEOdK19VHWw8cYb48wzz5T5fB62bSfWhDQEABmmL1By4OTJkwFU1skgCFLjfASSSTq+7yOXy2GLLbbAaaedJuM4xtixY9VrKaEJQF3uJ5hVi2EYME0TlmXhzDPPVAkZaelBSmsw7ZX0RNb29nY88MADAujas1LyDsB90BmGYYAuW4Mq0NMCte7yPA+2baNcLuOiiy4SF110EaSUsG0bhUKhW/W5ZVmp8MFEUZSwMSjZ/qGHHsL+++8vqdVkdfKaHhBllk610l+pVML777+PQqGQCv+CPu8QZLueeuqpAIChQ4d2U7ylIiKGYRqXxp8BB5llyZyQxAwA/Pvf/xZHHHGEMpjCMOyXDCZa5GbNmlWXFcMU+IuiKFGJblkW9txzz4TEO0ngUa/wRgjwUh9KoHKMH3zwARYtWqRkiwaacrmMcrmckINqa2sDkB4HD1VmWZYF27bV2CJnYL2x/fbbw7btfpkL6D1mzpyJcrkMwzDUeUmDgc0MLOQYKJfLePHFFwVVWadlbOnyrz0lkwHAsccei6OOOkr6vo8wDJVjIC3zM8OsLHSNvPHGGwAqDiOqVkkDpEZFyYC0nsdxjFNPPRXbbLONnDdvHoBKMqXneT06lRimJ6ga7pprrpFrrrmmGmdpSVCpVnqjaiUAeP7557F48eKElD1XoDMMw/RM2mwP/TiDIEAul0MYhrjooovEBRdcAN/3kc/n1Tqjvz4N+z8qMPI8D1JK5Qc2DAM33XQTDjnkEKknXUgp1f44LUn4fYFawZEt4vs+Hn74YZXA3+jo/d/1wrxSqYQtt9wSP/nJT+SSJUsQhiFs24aUUvnK6y3WwjDMipEOL/QgQxUtlPkGdEkpA139pW+77Tbx61//Wkn29JcBVCqV8NprryU25PXaP5YCCrlcDtttt51apHRpyUYyHCloS9x2223wPG+VKQrQGCXDgRxg1IMpDXR0dACoJDPQMdfTtVP9WXfaaaceH+/Le7/yyisAKuNFlxJjmL6gJ0K1t7fj5ptvhu/7qcnu1RPEgK6McLqRPfHb3/4WW265paTqfG6hwDDLh1rhvP7662Lu3LkIwxBDhw4FkI4kHdM0lS3X0dGhZLWpb/V5552nbEBa68l5xg4iZnlYloXttttOHnPMMcjn8yiVSmpNq9cE1JWh2tb2fR//+Mc/1O9kz1RXMTEMwzDpJIoiDBs2DECy+j4IApxzzjni2muvBSU4lstl9XyxWEyF/UoJoOT/Jb9oHMfI5/O488478YMf/EDqaykHznsPJSMAlf2QYRh4++23xcKFC1Ph36NkRyAZV6BzcuaZZ2LEiBEAoBIhSQUiDeeHYdJM46+wgwwFHHUZGQoKUCCAfrqui/vuu0/058QbhiHa29vxwQcfCDKuqmXlah3HcRKZp5R8sOaaa6qMQ1ro9L7gVLVezzc6riAIEAQBHnroISGlXGUSMeRgpvFLTi/dqdrINzKaHMdJGFD1GECnn9/4xjeUkddfPP/886pPV39VtzNMHMdqPs9mszjzzDNFEASQUqZig6Kv2XRNUTCd1kHP8zB69GhMmjQJG264oQSSGz+GYXqGbPFisYjLL78clmWhWCwCSEcAi+ZQwzDQ3NzcbU+w11574YwzzpC5XE7ZfsVikeUvmV7hui7uvPNO+L4P3/eRzWbVvqyeWiD1B7p8e7lcxuTJkwXNN7ReU4VcPe0vGIZhmP5HCIElS5YoP2ehUEgU1ZxyyinijjvugOd5yGazyp7L5XJ149/tC9SCic6Hbs9SMcd1112Hgw46SAJdBR5U0MYsG70VACXvu66LW2+9NRXjiyrPq/0p2WwWYRhi4403xsEHHyxt21bKrKQamxaVJYZJKxxAH2D0LHtdHpEWH1rw4zhGuVzGdtttJ3XZ1uWhO/ko4Kr/XRzH+PTTT1EsFhOVofXUE50cLhTAjOMYW265paRKISFEj71fyUiq55seLPn444/x8ccfq2Oj6sOBpnqsAhVVA3qukW90ffm+n7h+6yl4p4+h4cOHY7311lvpFgd0XnQWL16MadOmCTo/ZHCnIQOaWTUIIVAul9HR0YHXXnstUakFdK19jUxPGdBSSpWEt+aaa+L666/HyJEj1eN60t7S3oth0opu21x99dViwYIFqpIgDQF0mhdoPqhOtovjGL/+9a/xrW99S9LraC4WQiRa+xCmafLanxKq95D69z5s2DBMmjRJjhkzJjFO0tKfFUhWcMVxjFKpBMMw8Nxzz2Hx4sWJwDlBcrQMw6QbqqYlf0O9+Oz6Gzp+SsBKC7QO6HvbMAxVFbUQAr/+9a/FH//4R+XX1YtudPtWf49GqsLWbYtquzOOYwwdOhR33XUXDjnkEBkEAWzbThS09ZQMmhaFu+VRPe6Ayti58847l9oSlsZco9gwpmkmfKiEZVkwDAMXXXQRxo0bJ/U9lOM4CMNQ7atM0+xxr8QwTP3CXo4agQzErbbaCkBy470sdIOaAq763zmOg+eff14tdFEUKXmReljg9MC4vpHYe++9U1MFQ4bxjBkz1GNp2kQwfUO/9g866CCVeLIyUGIHYRgGHnzwQTWf6IG5ekoyYGqXTCajKs4dx8H9998P27bV+CJ1juq1oh7Wt75CKhmUKb3VVlvh3XfflU1NTQiCIJGgZ5pmotcxB9GZtKPPEXEc48UXX0ShUEAQBOzwQGV9b2pqwv33349tt91WWpal1I8ocacasjfYCdn40PUjhEA+n09UgJ166qlym2226TEhJS0JFrqSmGmaqkXC5ZdfvsoSoBmGYZjGgxRLLrnkEvH73/8evu8n2n0JIVAsFpVvmBLXXNdNxfpDdobjOLj66qux1157SbJZoiiC4ziJZAKy+YMgUGt1mtF9Knowfd68eeLzzz9P9EcnqpNwGxlq+XXOOeeotgFSSnVt6b5Xeqy6LSvDMPVJOnaxNUwURUqeBwB22GEHAL1ffKiSdFnBgkceeSTxfL1N3tTnhoIoLS0tOOCAAwb7Y60y6PifffbZROVhGgwUpm/o0s8AcMQRRwDov+B2EAS44447AFTmLPpfaXGQMqsOWgMefPBBsXDhwoTSCK1ptEbUk8JKXyBZv3K5DNM0Yds2mpqaMGXKFLnhhhuq80LnoydFHIZJM+QkCoIA9913H/L5fN3ZyAMFtfAZOXIkrr76agwZMgRAl0PIMAxYlqWqNMgBWV3xxDQmJDdO6xA99stf/lL+5je/QXNzMwAo6U8iDWszUFl3SXYXqJyHN954A88880w6TgDDMEw/kZZ1o7dQO5BisYhLL71U/PGPf+wWGM/lcmqNri6uanSEqLSf9H0fw4cPx8MPP4y99tpLUnCczlUmk1Fy8KSgRCqbaYb8hHog3bZtLFy4EP/9738B9KxKmRbfgmVZKJVKOOigg3DGGWdI3a9Ke0jHceC6rtonhWGYGgUmhmlkOMpRA9DiY9s2NtxwQzW56s7uZVFtVOqV2q2trZg+fbrQX1NPQS69tzmx/vrry3XWWSc1DjoyXl566SXeQDArhD63jB07FhMmTABQCRb0ZiwtLzln0aJFeOutt4TjON3kjRimP6AMccqgnzt3Lq6//nrlFNBVEcrlcioqzwmq/HNdV52nbDaLLbfcEo8++qhca621lAwkrZemaSKfzw/mx2aYmkBP+gKAJ598UrS2tgJAauzLZeE4jtqHbLrppnjrrbfk6NGjEccxMpmMknGkPoF6a400zcNphdZbCo7ncjl873vfkxdccIFyFtK6pEuZp2kf09TUpO6HYYi77roLANvIDMMwvaF6vUjT+rEsSFmMKqn/93//V5x33nnKZtMDdfRavTVho0M+AmpdCgCTJk3C3nvvLYGuBEDP81ShEhW18RhL9pQHus5nEAS4//77E88BjSff3hscx0EQBLjooouw//77qwOnc+D7PsrlcrdrjpO0Gaa+qf0IagqgiXWfffaRw4cP77HfxvLQnVZ6dfKzzz6LxYsXJ96LHIP1EEDXEULAMAxsv/32g/1RVhnkbJozZw4++ugjoUsmMszy0A3fzTffXAKV678/jDcpJT7//HN4nqeq0QgOPjD9hZQSlmUl1q2bb75ZtLW1IQiCxFijTHIgHVnQ5CApFApwXVcFs6IownrrrYdnn31WHn744dK2bSXjF0WRqhZkmDSjJ4hlMhnMnz8fF154YbeWEGlGSolyuQzHcTBmzBhMmjRJfv3rX1dOWsMwEsFROp/cIiIdUPKWYRg47rjj5K233opMJqMc0bZtq/FBbUXqbe+5stD6rF9D//rXvwT1YWUYhmF6Zmny0EwFCvj6vg/btlEul3HppZeKSy65RPl5qJLaNE1VOEH3Gx3qeW6apkq0NwwDN910Ew477DBJyX1kq5Jd4vu+anfGVPx5pJRLdssjjzwiZs2apV6j76XSdJ2S8l+5XMZVV12FH/3oR8rPqqsu0fkhNUBucckw9U06drE1jO5kOvroo1Xmm+/7vZLY6cnAJGNBSomHHnpIvY6MB6JeJnC9Z7thGNhpp51S5+B8+umn0d7err4z+n4Zpjf4vq8ST0iiqjdU9zwnyBh8/fXX1ZiUUqrAfL3MLUztY5omoihS838Yhvjwww/x9NNPw3EcWJbVrfKcpNgaHeoFT/1nTdNUlX8AsMYaa+DGG2/EBRdcIDOZDMIwRCaTgRAiFRJ+DLM8aM0ih+INN9wg2traBvMj1QxxHCObzSYSmLbaaitMmzZNbrHFFtK2bURRhDiOoavQVFf2M42L7/vIZrP49a9/Lf/4xz+iubkZhmEknNLUWoWk/gGkwoFPgXIhBFzXxaRJk/DBBx+k4tgZhmGYgUMPWAZBgEwmA9/3cdFFF4lzzz030ctbVwcC0pHgSC0MPc9LqNQNGTIEN954Iw444ABJvnFKLqfzxRLuXYFwPTEWqFRdd3Z24sknn1SV+/rYSkuCJEHB8hEjRuCGG27AnnvuKTOZjFJfymQyylcDdPm0GIapX9I1y9UgNImOHDkS22+/fWLB6g366/T7URShvb0dr776qnqOZGz0Ptr1gG7oWZaF8ePHp2bxoR56JJfDMCuCfp3suOOOCXWKlb3+KXgupcR//vMfVYkWhmHi/RmmP6huI0D3r7vuOnR0dACoVMFV935LC7SeG4aB9vZ2AFCZzyS3dsYZZ+Dpp5+Wu+22m/Q8D1LK1J4vhtHRFStM08SSJUvwxBNPcJALUPMEBT7L5TJs20Y+n8ekSZNw4IEHylGjRgGoBERpbk6bAy2tuK6LXC6Hu+66S1588cWwbRu+7yuFE5KLpX2nvvesl/1nXzFNE8ViEWEY4pe//KXQe2MyDMMwy4Z8Cuxb6M7QoUO7Vf6SnPtVV12FuXPnAqgkulHyWqlUSoWNRgnlZOOXSiV133Ec3HbbbTjwwAMltR8C0pHY11t0Gy2KIpUYSfbcPffcA2p5BUBVVqfpOg3DMBGjaGpqwh133IGf/OQnklQMyOcCpK+FEcM0Ko2/gtYBtm1jnXXWkdQrjTIJe4M+EesBdN/30draioULF3abqWmyr5dJnKryTdNEJpPB2muvnar+IR0dHXjxxRcTX1ZanE9M3yGH96abbqquecoaXVnIAfrcc88JoKvPI2U5cw8ppr+gdS2bzarNh2maeOyxx8SUKVN6zBRPQ3Y9QbK4ANDS0qIcAOQQcF0XQRBg2223xSOPPIKLL75Yjho1KlVrKMP0RCaTUQlgVIFimiauv/56VlFBl1oNVRDrtvhaa62Fu+++G0cccYQcNWoUBwRTyKabbipnzZol99hjD/WYZVnI5/PKxqxWPKK2K2kZL1JK5HI5PPDAA5g9e7ZST+MENoZhGGZlcRwHra2tao2lADHt7U477TRx2223wfM85HI59Xe0l250yE9q27aqxic7PwgCNDU14e6778Zhhx0mASiFu7TYJsuDKsvJl0eKUyTp/vzzz4uOjo5EAgcV7aTFR012rpQSxWIRADBixAhcc801OOKII+TYsWMBoMciEIZh6hcOoNcAUkqMHz8ehmGoCo/eomccUnZhFEVwXRcff/wxFixYoF5bnWFXDwaUZVnKKJRS4vDDD5d0nI2wCFUrCJBUMf0ehiE+/fRTtTBTYIjkjBlGhzJEaWxkMhkEQYCDDz5YDhs2TI03ChosD93Jt3jxYgBdRvITTzyhKl47OzvV62jcNsL1ydQOFCinqjYAuOyyy9QY1NfNNPWY0nvM0u9AV+IZ9cIDKufljDPOwJQpU+Rvf/tbSY4CIUTiNT05EPQKQnpdT2sQPc7rE9MbaNxR6yFiVYwfz/NUj0Syj6Mowssvvyz+8Y9/wPf9RK9iPVknLesbzSO6LLfOhRdeiH//+99y++23l3ROKKFOb7NULfFe/f1WJ9xxAl7fWVoLnurzX72G5PN5dZ8kTfU1oampCZdeeqmcMmUKhg4dmkj4pv+njxX9M9i23TDJW3q1Gtkb+mN6oupNN92kznFfE1gZhml8aK+jV3amSeWtWkKagsC6kmaaIf8MqbzQfXrcMAycddZZ4vzzz0cQBN2UO5em5NkoCp/VdgehJxmYpokrr7wS++23n4zjWKnZkd1DLc/0opBGsV+Wh642CUBJkgOVsSelxOWXX564TilZIS1zFKn9CSHU/EQte/72t7/hH//4hxwzZow6h7TXtCyr236qek7rab/F8x6zqqDxZ1mWGnf6YwwzqNCgvPPOO6WUUkZRJKWUMggC2RviOFb39b+JokgeffTRDeHh03vpvfbaa70+N/WA/v0tjSuvvFKSAVc9iTHM0pykhOu6ePbZZ6WUUoZhqMZVuVzu1Rj1fV+N0yAI1P3jjz++IeaXvkLn3jAMNY/39trWz6MuU5eWzUd/MHXqVNnZ2anOZ6FQ6NV5Twu+76v7pVJJ3fc8T37yySfyl7/8pRw7dmzCIDYMIxGId113mWOSKg2rg6A9vY5vfKOb7gzQpRX13wcS+hyEbdsqGLj11lur9TIMQxlFUeJa6u38nhZKpZK8/PLL5Te+8Q1J5xIAcrlcwuHY03euP7e8OYRZcSzLUoki1ehzey6XU+sAzft0H6h8p/vtt5985ZVXpJSVtUW3KaWsXBdpujaCIOg2L8RxnJg7nnrqKQl0JZYwDMP0hk033VR2dnYq32Ca5lYiiiIZx7E86aSTlM+BbYTeQclx5557rvL5tLW1qXPb1tamHtfXMhpvjY6+du+zzz5yWX5WfY/Ma3mF4cOHY968ecq3QOOmt/7FRsb3fVkqlWR7e7ucOHFiYmwR1cUGeoKpEELZ7vp8J4RQiR1849tA3Qg9SaTeFKyZFPDpp5+qSTeO48Sivix054X+N4VCQUmH1DuUCbjuuuuCjs/zvP5Y32qCOI6Xaazuu+++EkhWgLDEEAN0l1jSMQwDQgist956KBaLaqzpjr3eoAfdaPPe2dkpN998cw6ggwPog80mm2yiglv6upAWB8DyqLYl9AQ0em7JkiXy2muvlZtssknCQdXTxk2vVlxaUEYPwDPM0iCHlL4x6237ov5Ar4imca7bVg8++KCUsvtc0lv7vNHp6OiQUnbZ44VCQS5cuFD++te/lj2tYXpls37uqyugmf6hWj69+rlqdHuS/o72X9/4xjfkq6++Kj3Pa6gk5r5CtrWUFZtat/vK5bIMgkB+61vfUusqnU+GYZjlwQF0DqD3B7Zt48QTT1TjqFgsJsZST4lwaUBPGgjDUO6+++7SdV3o6mz5fF7ZQz1VDqcVOieXX365lFLK9vZ2KSX7XqopFApqb7TrrrtK3dfX2/HEycXMqsa2bViWpeZCx3HU+OMKdJZwrwnGjx8vx44dq2SKaFLtDaZpKsk427aVjM+MGTPw1VdfDdhnXlWYpolSqQTLsrDFFltIOj7ZQPKZ1QGzOI7V99jR0YE33nhDAD3LBTKM/D+JJX0c6U7QnXbaSV0scRzDNE31szdQQKNYLEKIipRce3s7vvzyS7bkmEHFNE2888474oYbboAQQmVKktwh02UXkBS1ZVmQUqp2MVEUYejQoTjuuOPwwgsv4Pnnn5e/+c1v5NZbby2BZB85x3FUz3WSaiO5P9M0lUpKHMcIgkAFcCiZh2980280Jl3XVePI8zxks1kIMfDXL/0PKaVaD33fh2VZyGQyuPjii7Fw4cLEZ2H50C6oCsd1XcRxjFwuhxEjRuC8887DO++8I0855RS5zjrrAKjMH4VCQf0dzSEA1JwCVBxFPVVqMCuOLu0KdM3RepW5fr7JliQbEQC++93vyltuuUW++uqr2HrrrdW1y1TmAnIu6ft3Oo+O4+CBBx7AtGnTBCWPlEolZacwDMMwy0a3GZkVg5TBgiDANddcI373u9+hWCwim80mWhLp7frCMEzNuab9aRiGME0Tjz32GPbYYw9J+wDTNFEoFJRPgV7HdDFp0iQAQHNzc6LlBNPVJoz2RnfffTeefPJJecwxx8jhw4cjDENEUQTLstDU1KT2RIZhwHVdtQ+iuIBesT7Y+3e+NfYtCAKEYajWBr01K1/fzKBjWRYuvfTSHrNLe5vlX11RFoahvOCCCxoiwkw9RTKZDM4999xu56jRiKIoIZP96KOPyuoqEr1qi0k31T2Je8pQfOyxx9T4okzb3s4tPckxlUol+cILL/RYYZZG6DxwBfrg0NTUhK997WtYsmRJYg5lkpWy5XK5x8zwcrmceJ0uy9va2iqvueYaudVWW8lqp0FP45Qqz5cX/BKi5/7pTLqg8aJv2oBVp7Cjj0MhRKI6lD7LX/7yF3Xd+L6v7vdWwaWR8TxPKdTQ+aDfaf3zfV9eddVVcvXVVwfQc+Wz4zjIZDKsWtHP6H07l4dt2yohwjRN7LrrrnLOnDkyjmPVFmVZ62oj78uWhj4H6OfG8zw1V4wfP17q7VAItvEYhlkeXIHedcwnn3wyV6CvIFQAQXa24ziYOHGi8un4vq/WrjAMped5qRlj1TY8nZMoiuT++++vxlpPSlWcBFeBbJpp06Yl1Cq5Cj05V3d0dCilLmo52NnZKa+88ko5btw4NdaWpuhX7evlCmBmoNELYMg3Qi0FGICvwEHGMAzsvvvuKrNI/l8GO9B7A1GfSMlh8sILLwzI513VFItFAJUsrh133BFAV0VcIxjQ+vdN6N/npEmTEEVRoicP3ZcNVIXPrBzVY4eqYIitttpK0nUTBIFa+EzT7HHsVUNzEv2dlBKZTAZXX301jz9m0DEMA52dnSgUCvjTn/6E3/zmNwm5tbSjX6N6pRxVh4dhmJDM1ucIAGhpacFxxx2HI488Em1tbfKLL77A+++/j+nTp2PWrFmYMWMGOjo6xOLFi1EsFlWWNDkabNuGlFLNS/rn6c38wzQ2+rigjVoURYlqmIFESgnLstTn0LOqaaxed911+NGPfoSxY8fCtm2EYcjzy//hui6klIiiSFUtCyES13YcxzjppJNwxBFHyOeeew4PPfQQnnvuOfHhhx+q19L3TefVMAw4jgPP8wbt2BoBUngAupJF6Huh8U7rQBRF+Pa3vy1/+tOfYscdd8Rqq62mKtFyuVw31aIwDJWaSVrncjpmvSotDEPlXL/sssvw2muvqRMThiFyuRyKxSIymUyiApBhGIbpThrXlv5ACKFsKFKw9H0ft99+u8jn8/L8889XRUpAV7V6Wnw7dKzlchmu6yp7xjAM3HTTTchms/Luu+8Wus2UyWTgeR7K5fIgf/rBh1ToAODII4/EW2+9pWwh3iNV7D3ygVByKo21IAiQzWZx0kkn4aijjsLs2bPlG2+8galTp+L111/HZ599JhYtWqRs82rfSZpUIpjBgdQkpJRqr0I+Q10ROa1wAH2QGT16NNZcc001SPUgem9kYqodF0IIFAoFzJw5U5CUar1D8idbb721OkfkvKl3qh2N+v1CoaASISjBonohZdJN9fWtJ5dkMhmcdtppyOVyiYAELYq9NXCrr7n29nb885//FJZlJRy0DLOqIQlV3/dx4YUXin333VduscUWyGQyDbNG9AXHcZR8O8n0kjQYABU8JAkxPVFGCKEez2QycBwHo0aNwlZbbYWf/OQn6j3DMJQLFizA559/js8++wxz5szBvHnz0NHRgS+//FK9P930Niy8yWYcx0G5XMZTTz0l9Ot5VdmvQRDAdV2Uy2XlFCNHWhRFePfdd8V1110nTz/9dGQyGWWjsYxjRY46k8mocxHHsZpbfN+H4zhK3t11Xeyzzz7YZ599UCgU5LRp03DdddfhnXfewcyZM0W5XFb7nziOOXjeT5CtR/Mv4bouhg0bhtVXX10eccQR+OlPf4ohQ4bA8zy4rqsSoCg5IoqihOS+nmjVkyMvTUF1ShjzfV8d80cffYS//OUv6gRQcKJYLMK2bXbAMwzDrAA0z7IPrHe4rqvsqJaWFrS3twOonMfLL79cNDU1yaOOOgprrbWWCuwBXf7GRl+/ybYh5Ubd/5rP53HnnXciDEN57733qhPB63YXQRCotm5vv/22ePjhh+U+++yDJUuWYNiwYYP98QYd27bheR4ymQx830ccx6pgQffV5vN5jBs3Dt/85jdx6KGHAgA8z5OzZ8/GZ599hvfeew+fffYZ2traUCwW0dnZycmXzIBTHYt0HAfPPPOM6Ojo4HUYHEAfdDbccEOZz+dVr2/q/biyzgcpJb744gt88cUXDRE8p949u+yyi9T7q1iW1c2JU+/oFR7lchmtra348ssvBTl3LctSizAHLxkgWWGqL2iu66K5uRm77747gK7qU7pmdEfq8tCD51EUYfLkySrowTCDiWEYieSQc845B48//rh6Lu1QUhZd/6RmIoRIBNWr/0b+Xx9cCrBTEIaC8fQcvcdqq62G1VZbDVtvvXWiAr2aNAVVmN7h+z6++uorfPOb30ShUIDv+ypgN9BQH0iyK4UQavzT/3ccB+ecc47YY4895LbbbgvTNFVwOO1ks9nEnKLPCZQI4ThOwhkbRREcx8HOO++MnXfeGQsWLMAXX3whP/roI0yZMgVPPvkkPvzwQ7Eqvv9Gh2xCOpdjxozBhAkT5O67746tttoKa6+9NoYNG5aoQiMHnx441/uoUosOmsuXNp+nYa6vrkAnmVzP83DDDTdg3rx56hzqSgs0zzAMwzDMQED9l4UQKniey+XQ2dkJAPjDH/4gLMuSJ598MlpaWtQ6lpbk0GpbXu8xTcnn1113HeI4lvfff78gm5Z8YWkPINH5Ayp24yWXXIJ99tkHw4YNazj//MpCRRyO4yiffWdnp6pI1xXYAChbPZPJYKONNsJGG22E7373uwCQSFTWE1oZZqCgxKooihCGIfbff3/52GOPNfbGrpdwAH0VoQc89fu77rqrWoRpMtQzAZeH7ggnR8m9997bMI4LWkxOPPHEbk7LRlg8KChhGEY35+OsWbOwaNEi9Vo9UNSfwXNybpIjtFpqt5Eh55Ze7VZP50D/rHQM5MA7/fTT5ahRoxKv1yXcewM5QckILBaLmDJlCsu3MDUFjf0nnnhCXHXVVfKII45Ac3MzgiBQY5eypYHKONaDBo1KdXBcv+716nz9ddV/U/2c/ntPFf7LSlxoFLuE6T8cx1EJkbSO6dJhA4kuSwZ0JaTpwVuaQ/7whz/gP//5j0p0JbstCAJEUaQCjytivzcC1baEPifo9rpeuU9/E0URRo0ahVGjRmGzzTbDD37wAwDA559/LmfOnIlnnnkGs2bNwocffojFixcLz/NQLBbR0dHRY4IFJfpUy/Hrz+stsmo1SK9LhgJJx5leuVKdQEl9zIcNG4bm5mY5atQorLfeepgwYQImTJiADTbYQH0ny1No0asOgOTc3xv7MQ0JbEIIlMtldY48z0M2m8VLL72EP/7xj4nFTh+Pq6pFBcMw9U0YhokASxoSk6qh9ZxaxjC9p9pXQ20xgcr69bvf/U60tbXJiy66CJZlqYpZ+rtqP6ve+qUR0G3UnpLJhw4dirvuugtHHHGEvPvuuwXJlpPvkAqcdHRp80ZGV831PA8vvviiePbZZ+X222/frWgnDEMlW057pzRQ3WIXgAqeA+iWhNrTdVX9WLUfhmEGCn3/RzEqrj6vwAH0Aaa6mpz6zdHje+yxR0JOVf/ZG0ccVSMDlU2567q49957Gya7XQiBESNG4Bvf+Ia6kHV52UYw4vQekvRdGoaBBx98cMD/d1NTE4rFonIkVo+bRji/y0J3oNq2rTL7yCisdcgQzefz6OzsVEb9WmuthTPPPLPP708JOkBlXmpubsbTTz+NOI5Ts0lgaheSxCLZ2XK5jF/96lfiO9/5jtx4440Tm3/KADZNE7lcjjOkGYZZJrrqwsMPPyyuvvpqedJJJ6lkTvpZPc8A6XR0ryi6fUmOWcMwsNpqq2Ho0KHYddddlZx7EASyXC6jra0NX375JRYuXIi3334bCxYswKeffopPP/0UX331lejo6FAOTbLpKPBcD4mRukONbCzdTh0xYgTGjh0rhw0bho022gijR4/Guuuui3XWWQdjx47F0KFDkc1mYds2hgwZ0uP/0NtFMSsPJSFQ0mo2m0VHRwd+85vfrDIVDYZhmEaG16qBIQxDDB06FFdffbXwPE9efvnlaj9NCaGtra3I5XJq/yylTM2+mYKUjuPg6quvRmtrq3zyyScF0KWkpAfPaU9AgeJGl9kmfzGpHARBgKOPPlp8+OGHUt8b0XjSlWPTlmjMMExjwQH0AYaqaShoTliWhTFjxmD8+PEAupxtembWihiN5XIZtm3j888/x/Tp0xvK2lxrrbXkaqutBqBrwV6WdGC90VOQ2vd9PPDAAwN+gIVCoceKFnIcN7oDiByU5GTNZDJKGqceJMpJYpkkuWzbhpQSZ555psxms31+f126HQBeeuklvP322wLontnMMIOB53mwLEtdr77v44ILLsDf//532LaNfD6vNv7k7G5vb0dLS8sgf3KGYWoZsjdzuRyKxSJOPfVUsdtuu8n1118fQJfNJKVEGIZwHEc5ktLiZOwr1X3WqLqpqalJ7YdyuRyiKEJLSwtGjx6Nr3/96wiCAAceeGC3t6P9VhiGmDdvnkqAqO4BricH1gq0r6Gb4zjIZrNoaWlBU1NTtzFFlVBLq0ahntxUsUJ7Jq5e6R/ovIZhqM7pn//8Z7zyyitiWdX9DMMwTO9pJJ9freA4DlpbW2GaJq6++mrhOI687LLLEvbB0KFDASSLtej3RrcjyEaM4xjDhw/Hww8/jO9///ty8uTJolQqJeTLgyBQ7aeklA0fPAe6FDzJF2hZFj7++GPceuutOOKII5RaFylH6NcvB88ZhqlneIe3itCrpok999xTUuY6LSZklOh9S5dFtaTelClT1HONkAEvpcQWW2yhnGp6ZXAjGG/VRgU5Yj766CPMmTNnlfx/AIkgKUls+r7fEOd4WQRBoBy0xWJRnY9yuVwXMiXkABZCIJPJoFQqoaWlBUcddVS/BAl1RQIpJX7/+99DSommpiYVtGeYwYSyvvXf77nnHrHWWmvJP/3pT0qunaruyuUyWlpauI8xwzDLhOYWmkOKxSJOO+00PPzww4kqHZLPZlYcPYGTfpJdptvG1Wpetm0rm1V/Le0TTNMEJToA3eXP6e/qAUrwpIA4HSONuaVV1uvrmy5rr59rZuUxDEP1RLUsCy+//DLOOecc0dzcjI6OjsH+eAzDMA2BvmbVul+mXqD2RGEYIpfL4c9//rNoa2uTN9xwA6IoQrlcVq3OfN9X9m5aEkRprJmmqfwHkyZNwsEHHywfeOAB4boufN+H53nq9VSZTi2pGhlSTiXbMgxDNDc349xzzxUHHHCAbGlpSbQKIuXKNCRfMAzT2PAMNsDoASgKcpPBss8++wCAqlqh56ivYm8pFouqEvW///0vgKRzqd7ZfffduznSGkWiHuhyjgEVg0RKiaeeemqV/G/qP0r/l6DALH22Rr3RMXqehziOUS6Xu/V+rGX0eYOM+EMPPVS6rtsvFbaO46jkldmzZ2Py5MkCAAfPmZqBsr6FELAsSwXT//a3v4lHHnkkkZxWKpXU743enoJhmL6h29DFYhGO4+DJJ58UF198sao6IVudknOAxrK/BxpdJp8C5LZtd6uspmpf3/dRKpWUrab3U4+iSNl1PfUNpNfTe+my7oNxA7qC37pdSo/pCQKWZSlJTCllYo+oV5nrN3p/Oi90frmar38gZ7lhGGhra8Pxxx8P27Y5eM4wDNPP8JrVv+gqPGR/3XLLLeL0009HHMfI5XLUPgeZTEYl8aUheA50JQqQf4HsrJtuugmHHXaYJHufbE2yufRkg0aGFHZ133FHRwdmz56NCy+8EEIIdHZ2JvzJ9He1pv7EMAyzInAAfYDRKyboZxiGcF0Xm2yyCYCuRXdlJJHJyAEqQbRp06ap/9sIOI6DCRMmqAw2Oke0cNc7lOFIhoXrujAMA0899dQqydDzfV8ZzqZpwnEc5WyzbbtHp1wj3SzLQjabVdem4zgqwFYPEu7kDKZs12w2izPOOCNRbdVXaBzed999AKA2T7yZZQYbGoMkEWYYBjKZjOq79dOf/lS0traio6NDXevFYhEAB9AZhlk2ZGOSE42qTc866yzx4osvqt5/JNdo27ZK4OH5Zfnowe6enHEAEhKRAJSsueu6Sl6TqrLpfWhd0APHBNnbURR1k0xf1TegS5pWt0vpMaruoc9Mx2GaZsKJTecoCAJ1Tuhv9HNDjuA4jrkFTz+g28AnnXQS3nzzTUHqCQzDMEz/UL1uNoqPczChSmBKTKQWhldddZU444wz0NnZqfbTAJTqTU92WiNCNqnneWrclctlDBkyBDfeeCMOOOAAST5+KkSi1olpkXAHuq7FpqYmAJXzdu2114qXXnoJQ4cOVS32qNCPYRim3uFd3ipAD5wTG2ywgRw9erT6PQiCxGa8txl+tBh5noclS5bgnXfeEfS/GiHANWHCBLn66qsDQEMvvHpvIc/zVJ/pgcYwDOTzeQBd1e8UQNZ7gzfqja5Juv7CMFQBtnrIsg3DUDmNXdeF4zhYe+21YRiGqkjv6/sDQHt7O26//XaVrAPwBpYZfEzTRD6fV9dsGIYqYz6KIixevBiHHnoompubVWArl8ulYnPLMEzfoKQbSlBrbm5Wc8cpp5yCOXPmwLIsZTPpQeBGtlf7Cz0JlhIaASjbjALA1bZYGIbKIUeymWEYqnkfQELqvFrBiqrRa6ECHeheha6/Rg+w03FQAgCNNQqo27atVMzob6gCnYLrlGhWD/ZtrUN29nXXXYc77rhDDbJ6UK9iGIZh0o1hGGq98jwPjuPA8zz8+c9/Fpdeeik+++wzAFD7Z/KTpSEBT088BCpBcV2h8rbbbsOBBx4owzBM+BLTAlXo5/N5WJaFQqEAoGKfFotFnHfeeUqtkgqSdNVMhmGYeoVnsAGGsvvIKULy7RtvvDGGDBmiXkeOICklfN+H67oqO3BZ0N+4rovHH38cra2t6vFGYM8991TGHTnSenNe6gVymJFR5vs+lixZggULFqwSB6weRM5ms/j5z38uDz74YAwdOrQuKrD7imEYePnll3HKKacIctYCleB5PRjC9Dkdx0G5XMZaa60FoGKsUiZsX6Dr7LXXXsNbb70l9P5jNK8xzGAhpUShUFA9SPVeZHR7/PHHxUknnSSvuOIK1Y8rm80menMxDMNUQ44x0zQRRZGSZjYMA6+99po444wz5F/+8heMHj0a5XIZruvCdV0V1G0UO3WgIHter4TSA8a6ghcFxk3TVPM9Pd+bav/q/ufV9weTZfUk7+lz9zSu9Ap1PdiuV6Az/c/MmTNxzjnnCLKHSf2Ge/UyDMMwtQqtWbRvpkp0shfOO+88EcexPPXUUzFs2DDVM50SRhsdvaVQEATKp0bKRk1NTbj77rtx1FFHyTvuuEOQNLnjOCrhoJGh80IFSFJKlcRZKpXwxBNPiBtvvFGecMIJaGlpUTYqJa/Wiv3NMAyzorD3eIChDXUYhqrvh2EYOPzwwxOv050dejXL8jBNU2WB/fnPf1YLU70EtnQnAxkd9Fg2m8Vee+2FYrGIXC6HKIpUdYUedK5nqqtKHMfBvffei2KxqJy2Aw0ZeqVSCfvttx+23357JbXTKA5gukZ0KID297//XSWheJ6nJNEp2aWWIblI+g6bm5sl0H/ZnYZhoFAoYOLEiQIAB8+ZmoLmRz0DHECiws91XVx77bVijTXWkKeeemq3pDYhBDo6OpT8mC4RyBs8hmGq7TBa+x566CGxwQYbyPPPP1/ZF9UBT0rMW9rvaUfv112Nfo56svdX5BzW6/nu7eduFFu9lqA90NKS7ebMmYODDz5YzJs3T43PRmszAwIG0gABAABJREFUxjDM4BGGoRBCSD3JrKekqkaG7K1cLsd+h36k+lzS76RuY5omLrjgArF48WJ5xRVXJGwM2h/T6whqjdMI9sjSVGH1hETTNHHllVeio6NDTpo0SbiuqwpYSqUSMpkMyuWy8udSkLkeCnSWh34MNCdRQJ247LLLxI9//GM5cuRIdc4o2ZhhGKZeqf8Vrg6gSl4Kpufzeey55579soB6ngfbtjFv3jy8/fbbQu9fXQ/GtZ6hT8YbJREMGTIEo0ePVrLR+vE0UmY/OVnomO68885VFjwHko7JjTfeuKGC53RObdtWUpZ0Xg3DQEdHB958803EcayuU/qbWg+eV6NLoPbntf/II49g9uzZSg61v9+fYQYKy7KUrO9FF10kXn/9dYRhiI6ODjiOoypKm5ub1cYfAIrFIo9xhmGWSalUwsUXXyxuv/129Zhpmujo6FB2VU8S4o1kvzJMo0KtAciuDoIAvu8ridIzzzwTs2bNUq8FuhIZOHjOMAzD1CtRFCGXy+Gvf/2rOOuss5bZGlBXa0rT3jmKIgwbNgwPPfQQ9tlnH0nKUyT37nkepJTq3AAVO4IS9hudefPm4dBDD0W5XEYURSp4znsghmHqmfqPkNU4ei80yjrbeeedZbVTbWWhrLjZs2dj8eLFiefqZYEihwMF0OM4RhAEWH/99eWYMWMG86OtEkg1wDRNfPbZZ/jvf/8rVtV3RxmkQKXf/GqrrQagfsbO8qjuM0mZo5QgsGjRIrz77ruJ6ureSoLWEkIIWJaFTCYDoP8qxOM4xn333YdyuZx4z0ZIrmAaH1JjEUKgWCziu9/9rnjzzTdVT/SWlhYUi0WVIQ5UktIoaYthGGZpUD/IX/3qV+Kjjz5KVEoR1bYUVZ83io3FMI0KyZHqVeWO48AwDJxwwgm46667RBRF3dStWGGCYRiGqXcoYP7nP/9Z/OxnP1My5qR6KKVEqVRSbXUKhULCr9joCCGUfTBp0iR85zvfkbZtw3EclZSfz+cTSjamaare4I1OEAR4/vnnxYUXXgjTNFXlOdtHDMPUMxwFGWD0IBYtHLvtths6Ojr6RWbZNE2USiW8/vrrKqhFEtT1hh6Ui+MYu+++u0pAIOmbRkSXrX/55ZcBYJVJ1OtyYKeccop63DTNuqvA7gk96KuPHzLuZ86ciWKxCMuyEtLN9RQg1uWqW1pa+v293377bQDJippGvRaZxoI2sJRg4nkeDjzwQPHmm2+qliG5XA6u66o1M5PJJK4phmGYnqA5Yv78+dh5553FjBkzACBReUJJPPp8wgE2hqkP9AA52QjnnXcebrvtNgEgoRYmhFAJe/WWhMswDFOLkL3ENtOqh/zWYRjinnvuEccffzx834frumhra4NlWchms0rNLZ/PJ6qtGx1qq0DH/Nhjj2GPPfaQvu+rYHmhUFB2QZrODdlBvu/jb3/7m3jllVfUOOFWDAzD1DP1EyWqU8IwVAaI53kwTRNf//rX0dzc3C/vH8cxstksHn300YR8cz0ZmrSQ6j1lLMvCAQccAKArQEjPN1pvWnLKeJ6H6dOnA8Aqy+Ck85jL5bD//vsnJM4b6RzrQXEyZIGKPHl1soCUEkEQ1MXx65VsURRh9OjRief6immaWLx4sbBtO3GdNkJyBdP4UIIQqZqYpol58+Zhr732Eu+//z4cx0GhUAAAFVAHUDfXP8MwgwvZ9wsXLsTBBx8sSqWSepx6QdI6zUk5DFM/hGGort1yuYxMJoO//OUvOPfcc0U2m1V9zuM4huu6ao9Bkq0MwzBM3+H92OBAUuSmaSIIAtx0003iqKOOQhRFGDJkiNo/U69voNICLQ2QXDv5rH3fh2EYeOihh7D//vtLkrXXC3KEECoBodEh+wgAFi9ejH322Uf4vg/P8/h6ZhimruEA+gBDiyVQ2YxLKbHpppv22/vT4jR16lRBGW+0qNdDFa3+GelYoijCuuuui29+85sAuqS39QrhRiGOY9ULJ5vN4rXXXgOw6o6RHERrr722zGaziWqKRsiSpGsB6EpKkFLCsixIKfHII48oufx6qzwHkpvKKIqw1lprAei/JBPqF01JHhQUAFjGnal9qFUD0KViIqXEV199hZ///Od49913kc/n1RpNTgK99QrDMExPuK4Lz/Pgui7CMMTMmTMxfvx4fPbZZ936nlMyTyPZrwzTyJimmUiA+cc//oELLrhAWJaFYrHY7VomxZv+UJdjGIZhuuCg26onl8shiiLVatL3fTz44IPi1FNPRRAESp3Ftm24rotisdjvSoi1Cp0TUpsiv6JhGLjppptwyCGHSL2gTUqpAueUbNDIkC+ZZP8XLVqEo446KuHPZxiGqUc4AjLA0IJKi8W3vvUtueaaa6q+Mn3Ftm1MnToVS5YsSTxOWfG1Djknqqtad9llF6k7IXpyRtbD8S0POgbf99HR0YFp06YJMkhXVQBbSontt99ejUnLshqmekJPygCgskUBYPr06Zg1a1ai0p8cZvTaeoE+69prrw2g/+SR5s2b1y2bmMYGG8BMrUOSqrRptSxLXRsvvfSS+PGPf4w5c+bAcRzVB53WTg50MQyzLMrlMrLZLMrlMoQQaGpqwnvvvScmTpyIhQsX1mUrJYZhKuh2wOTJk/GTn/xEtLW1qceEEKonOiXh0f6Jg+gMwzB9h3wN7HNYtWSzWdXisFoR86qrrhKnnnoq4jhGHMdob28HUAm4A+kJEJP/WlebiuMY+Xwed955J37wgx9I/dyl4bwQFDgvlUoYNmwYbNvGv/71L3HiiSeuEoVVhmGYgaJ+IkR1ShAEKogOAD//+c+VFFx/cdNNN6kAWr1t3Kkqn4KalmXBdV3svPPO6jVkoAHJytpGCHCQ48VxHEybNg2LFi1SAcpVkSBA42bChAnIZDJKgqgRqs8BqGuBHNk0djo7O/H000+rMURJC/qYqqfxRd/jyJEjAfTfZ//8888BVOStTdNUxj9l3jJMLSOlhG3byrmtt6cwTRNvv/222GuvvTB9+nRVTZrJZOoqeYZhmMHBdV2USiU4jgMpJTo7O+G6Lh599FGx//77o1AoqLmHYZj6ghLq7r77bhx66KECqOzLoiiC4zhqb6oH2sk2ZvuYYRiGqVdKpZJSXyF/ZHNzM4rFIkzTxN///ndx1llnwfd9tLS0qGKLIAhSIVFO/b3Jf0jnyDAMtSe47rrrcNBBB0kA6jHLslKRDFIqlVSsY8mSJap95g033CBuvvnmQf50DMMwKw97iVcRhmEgk8ngxz/+cSKg3huopyKQzIgPggCdnZ145plnBAWWDcOoq+phksolgysMQ9i2jXHjxqnXWJaVkOEmGiHIS44YALj88stVBiOwagK49L/23HNPFcgH0DAVmKRUQJmQVGXvOA6efPLJxLUEVBI6yAiuB4UDPXEmk8lgzTXXBJCstO0N+hxD5yKKIkyfPh3ZbBa+7yfk8IH6OD8MEwSBus4pgC6lVOP53XffFUceeSSmTZumNnu+76u5Uc8Y19UYGmF+ZBhm5aG5QQ+S02Mvvvii2HfffTFnzhz1GPVSJvTEUP09oijiwDvDDDD6XrlarQqoXJd33XUXjjnmGNHW1oZcLgcppUo2rn4PoGuPwRVWDMP0Fb2ARCcNATidKIoSQdm0Hf9gQXtl2u92dHQAqHwfURThyiuvFGeffTaALsVV27aVnRsEQUP7ivR2b9WJ93EcY+jQobjrrrtwyCGHSJK81/ui95RoQAH5RkBX29Xb6B1zzDFi8uTJajwBjT9WGIZpHDiAPsDokrAbbbSR6jO9Is53qqKlxYcMR8uyMH/+fCxevFj1sqbFp16Cy77vq/NBBldTUxPWW2+9Qf5kqwYyNOfPn49nn31WVThQwHdVsPnmm8vRo0fDcZyEgdMoGxRd7j+TySCKIhSLRbz//vt1f4CU0Un36brRDfRlQfMQGfH6RskwDLz33nsJA5jek4OHTCNA/cree+89ccABB4jnnnsOQGVTTEklruuqpBKSpwPYgcMwzLJ54YUXxMEHH6yUhijRDag4i/TEULK/aO3WHXMMw/Q/lmWhXC4rFTRq40JJd1dccQVOOukk4XkeTNNEsVhEJpOB53l1pfTGMAxTz+i9pJnagCrTL7/8cnH44YfDcRwIIeB5nvIpGYahfHCrUl2zFiD73nEcXH311dhrr72knsxPreMIvaBsVfqAB4sf/vCH4rPPPlM+RmqhycpdDMPUOhxAH2AoIGWaJr71rW+pzLIV6eFNG3U9qBkEAYQQ+OCDD1AoFAAkM+HqaXNf/Vm/853vyGHDhg3Sp1m1+L4P13Xx8ccfq+pnIYQK3tCmYaBuURRhr732Ut8B9fIBGqOCQpds1u9/8cUX+PLLLwfzo/ULevuD7bffXjY3N6vHe/v3QNd8ZJqmmkeEEHj77beV5BS93jAMDqAzDQGtqZ7n4fPPP8dBBx0kHnjgAfi+j2w2qxwEdH2QEyAtDgCGYVYe27bxxhtviK9//evizTffhOu6au6g1hKe5yXkn0nekecYhhlYyH4WQiQqyaWUuPjii3HxxReLjo6OHtf8elJ6YxiGaSTYBzH4UJC8ubkZt912m5g4cSKA7i3+qDWkZVno6OiAYRgN4V9cHmRX+L6P4cOH4+GHH8Zee+0lKThOQeJMJqPk4CmIrKtCNiqtra3Ye++9xeuvv57wLebzeU4gZhimpuEA+irCsixss802ALBU6beeqK441yWbAeDpp59WwXR9g18vxolhGIkMPMMwcMwxxwBIT5YiALz//vsqa7O6z/tA3pqamnDAAQfAsizVjx6oGMD1omKwLGgM6deHYRh48sknVVVpPUMBPiEETj755IRzvjfXj76Rqd6QdnZ2Yt68eao1BAClpqEH7hmmntHnCM/zcNBBB4mbb74ZnuepsU+bWnICVK9bDMMw1QRBgObmZsyePRs77bSTeOmllxJVVI7jIJPJqMf0PQEH6Bhm4LEsS1WUu64Lz/Pws5/9DGeffbb46quvMGrUKABQjl1dkYlhGIYZeLgCvfagPXBHRwccx8H1118vfvCDH8C2bURRhPb2dpimCdu20d7eDqASbK9uB9ioUP940zSVn2HSpEnYe++9JVBJQCC/QxRFqtAnLT3S4zjGnDlzcPjhh4vW1lYAXe2sOEGGYZhapvFXsBohDENst912AJAIiPeGnhYSCrT+61//EvQ8BeYp660eAly6kSCEwNixY7HDDjukxnlIWXaPP/44AKgADY2Nga5AtywLa6yxBgAoo03vGVzv6L2EKFgcRRHuuuuuhknQkFLCcRx873vfSwT1VvQ71NUtoihCW1sb2tvbRXX1PlFPKhcM0xOO46iEJdM0USgU4DgOJk6cKM466ywsWbJEKbwAXQkkQM+9yxiGYXRIkt33fey5557i6quvVsl7ZLNTUhq9HgBXYDDMAKMn1QLABx98gAMPPBD33nuvIMf3ggULAFTsXbIFSCmCYRiGYdIItSMCuopUHn74YXH66acjDEO0tLSgs7MTQghkMhll9xaLxVQEiKnnOancUEL+TTfdhMMOO0ySv4589WSH+L6fOLeNSiaTgWEYmDVrFsaPHy9eeOEFALz3YRim9uEA+gBDAbwxY8Zg3LhxkFLCtu1e9yimDDa6AVDZex988AFmzpypAqH0+noyTPRMRCklvvWtb0kgWW3f6HR2duLjjz/G0KFDUSqVkMvlYBgGhgwZgmw2O6C3nXbaSdq2nQi20rlvlAAzJQRQJekXX3yB//73v/VzkfSCddZZB67rIpvNqmB3bxNoaL6g642k3FtbW9HW1oY4jtV7GobRUBL/TLqplmoHKtdDPp/HX/4/e+cdHldx/f3v7N7tK8mSO7iAMTY2DsUYMDa92nQIoSYEAoQSCCUhCQRIgBRCgNB7eIEAAUIxAYIhgDE2xRQH/3AwzTYY27iqbr1t3j+UM5p7tZLW1kpaSefzPHqkXe3evffuzJkzp958szj00EORyWRUGbZgMKhKq3GPLoZh2iORSCCbzcJ1XcTjcaRSKfziF78QZ555Jr799lult1MVGT3zpK/oXwxTzmzcuBHhcBjffPMNZs6cKebMmSP0VmuErgPTHp5hGIbpenqbbbM/kMvlQG0DyRls2zb+/Oc/iwsuuAD5fF4FmofDYRiGgcbGRvWevg4l7VA1O6D5PlVVVeGvf/0rjjnmGEkB/IZhwHEc1fu8P5Rwz+VyqkXeV199hVNOOUWsW7dOZeMzDMOUKxxC3cWQEezEE0+UejbspqD3q9adYi+++CKAZocnOUD1Rae3OLh0Zy1ln2/uveptuK6LZDKJhx56COl0Wg4aNAh1dXUIh8PIZrNdnuUYiUQwZMgQAM3KTCgU8kRK9gVIQaU58uabbwJAnwkSkFJi7733lrlcTkWtklLaEX6ZArRk1n744Ycq40Z3mlOfIjYgMn0BfRyHw2Hk83nk83mEQiG8++67YsqUKbj//vvlQQcdBKDZKZbJZBCPx3vqlBmG6QXQ+hkIBJBOpxEKhZDL5fD000+LlStXyj/96U+YMmUKDMNQazatyX1F/2KYciUYDGLgwIH405/+hD/84Q+isbFR7RUMw4BlWUgmk0ilUp62RX2h/RPDMExvQ29vyPQ8TU1NSCaTSKfTiMViyGQyMAwDDz30kAgGg/KWW24B0KwLJxIJ5Tyn7Oy+DOkLZGfMZrPqmsPhMB5++GH88Ic/lM8884wy3Pc33aK6uhp1dXUAgBUrVmC33XYT//jHP+SUKVN6RRVdhmH6J+xA72Icx0EkEsHpp58O27ZhGAZM00Q4HC7KydWWkmhZFl5//XUEAgHPgkvHDAaDvcaBTg6MQCCA8ePHIxaLqYycvh6FJqWE4ziYOHGiUihHjhypSv50BzRmdOer/nxvh8oBkfP3jTfeANA3NmAUBDB16lREIhGVPV5sYAApqFSampR7ki+6PKF5SuWue4t8YZj2ILmrV6rQqy7U1tbi4IMPFr/4xS/kNddcg2AwyM5zhmE6hHRY0mdJn0qn03j99dfF0Ucfjdtvv10edthhau3VM9D7gv7FMOXK2rVrccUVV+D+++8XiUQCQHPVOKouEwgEkEqlAEBliVF/zlgs1i+yxBiGYRimEPoamcvlADTrrq7r4t577xWhUEj+8Y9/RDKZRDabRSwW6zdJUpS8Q/YFyi4ne1symcTjjz+OH/3oR/KRRx4RgUAAtm0jHA73iwp3wWBQOc+BZh3rm2++wcEHHyyeeuoplbTAMAxTbrB1ppPoJY0LEQwGMXToUIwePVqVa6SS2cU4SKmfOeDt15ZOp7FkyRJRyFGmG/97A+QsllJi8uTJAFr66fR1gsGgcmKSQqmX8ewO/EZaetwXjLc0D3K5nCpN/9ZbbyEYDPYJBzpdw0EHHYRsNuspw14stm17Ij0dx4FhGHj55ZcFHYuci/T/3iRfGKYjKAjNsixPAJH+v+uvv17MnDkT77zzjue9/koMmUxG/a23XtHnkP43wzB9E701hJRSlbkkVq1aheOPP15ccMEFSiaQbqI72+n9+rpLxkqG6e/oc0Ofc4R/Dw00V6KaNm2aeOKJJwTQvG4Hg0FluCYngP4Z+XxerdvsPGcYpish+58/mK6vJ5b4IZkej8d531Rm6Gukf+8spcT9998vzj77bORyOcRiMZimqaq70Gtp7SbHMtA39Ft9nuoBA8FgUD0OBoO49dZbcdRRR0nXdRGJRFRrOaC5T7i/vVNfCT7w62m0/8nlcjjyyCPFPffc43ktvZ7Gi/5+v12S5QTDMF1J7/eQ9TCu67YS1HrmtOM4GDt2rCTnOf3fsqyilGDKCqWSskBzD5WNGzd6Ird6K5TJGggEsMsuu8gtt9yy6OAChukIGl/RaBRSSjQ2NmLNmjWCMsJ6O1JK7LTTTrK6utqTFVvstVmWpXov0b0KBoP4+OOPsX79+q46bYbpNeTzeWW8mjNnjjjzzDPFbbfdhsbGRlXqVUoJy7LgOA7i8Tgsy0I2m/W0jgiFQmoT2B+qqzAM0z7RaBSWZeGee+4RO+64o6oqRZimCcqMpcov1DeQKgYxTH+G1lMKAs3lcq0c5oZhIJ/PwzRNrFq1CjfeeCNmzpwpVq1ahaamJgBscGUYhmGYUkEBII899pi47LLLVPUW13U9bYtIr6XWRdlstt/ot47joLq6GrNmzcJhhx0myR6ezWbVfaGWiXoLmWQy2cNn3nkK2UEooMJxHJxzzjniN7/5jdLRAoEAGhoa1H2gllfkeKf7pfecZxiG6QrYgV5C/IsB/b3XXntBd6ADnetPHggEMHfu3D7hQNcjys4666w2+70zzOZCY8y2bcyePRv19fWeDK/ezrHHHutxnm+KIZDmGJWXpXs1Z84czjJnmP8RDAbVhvXzzz/HVVddJY466ih89dVXAFrKuwaDQaRSKYRCIVWqLp1Oq7lEBoJAIMAGe4bp51CWTTQaxZIlS8RRRx0lzjjjDPU8tZ+hEplAcyBOX9FdGKazUFAaZYTHYjGEw2EV+JbNZlUrNdd1MWPGDPz85z8X+XzeUxHCX5WqP1RAYxiG6Q2wQ6z3Qa3/hBC4/fbbxfHHH49IJIJAIADTNFULUsuylMNc7xPeH6CEOgB47rnnsN9++8lQKIRwOAzHcSCEQCKRAJV31+0MfQV9blM1IQoY+N3vfif22WcfNDQ0AACqqqoANAcXk5+AEhVIz+svwRcMw/QcbIUpEf4FQC/duv/++6v/03NkGOsIUjQikYjKcguHw3j00UdLfAU9g5QSoVAIyWQSxxxzjHreXxaXYTYHx3GUMi6lxN133+35X28nHo/jkEMOAdAidzalRzltYMggT/0f586dy0Z6pt8jhEAsFoNlWWrDGggEUF9fjzfeeENMnz5d/PnPf1ZBOdlsFslkUmWjG4aBiooKFahC6xo70BmGIahPYjqdxsMPPyz22msvPProo8opSAG4HFjKMF6oNVMoFIJt26qFCpWJjcViWLduHS655BIMGDBALF68WLUmosA3yoZjpznDMEx5QfZT/2+mvKF+3pR1/txzz4kzzzwTlmWpUuWhUAihUMgTANdfWngCUAH15DCePXs2Dj74YEml7oPBINLptNJX/C0XezP6d+yf0+QQd10XH3/8sZg+fTpee+01paeFw2GPjdJf2Y99CAzDdCXsISkxfqP44MGDMXnyZM/zlmUV7eACWvqdULn4uro6vPHGG31Gg7QsC+PGjZMDBw4E0ByBSNkCDNMZSJmyLAvpdBpz5swRfSm6tbq6GuPHjy9YCqlYJZuiXwnHcfDxxx/3GfnCMJsLOcVpblH0PNC88f32229x+eWXi7322gvLly9XfcuoLJ1/jdejzTlAhWGY6upqZLNZTyDbhx9+KH7wgx+I733ve/jqq69URgXJFMqqZZj+DM0FAMoRrs8VwzAwa9Ys7LzzzuL2228XZLinikt6thPt0el/DMMwTHnAba96J9SulJKlHnroIXHyyScjl8shHA6rwPRoNKrWcqB/7I+pXDvpKpSVP2vWLBx99NHStm3Ytu25F0IIlVTXF9ATDv3zOxQKwTAM2LaNpUuXiiOOOELccMMNKuBACIF8Po9cLuep7EfJCwzDMF1F31+hugFS7Ar1Qt9rr71kMpn0LAxk+ComA42UD4o6C4fDmD9/vuqN3tuh+zJhwgSVDUtOCNM0e/LUmD6AHtn56aefAoBSvPoC22yzjYxGo+p6NkW2ELFYzGOM//bbb7FhwwYOYGH6PfF43JMtblmWimym7HTbtrF48WKx8847ixNOOAEffPCBCl6h31Qqlkq4s/OLYZh4PI66ujq1fruuq+RLLBbDiy++KA488EBx2WWXYcWKFXBdF8FgELFYrM9koTDM5kJzAWjW6ykIpaGhAe+88w6++93v4rjjjhPr1q1TgWv5fN4T3Kbryv5WRgzDMAzDbB6UgU4VVEOhEJ566ilx6aWXoq6uTrVGo/10Y2Njv9FtqW0M9Tk3DEO1l3zggQdw0kknST1wREqpHOd6+5m+gt9uaVmWCow0TRPZbBZXXnmlOOCAA/DFF18AgCrZTn4SrtLFMEx3wA70LiIYDCIUCuHoo49WjwGo8sr6c+1BUVT6hv6VV15p9VxvRUqJYDCIPfbYA0BLT0gAHEHGlASKTHz11VeVwtpXeqAfdNBBnusgBXRTyhf5I7ufeuopTyQww/RXMpkMXNeFYRgIhUJqzRVCeLLfYrEYmpqa8PTTT4tdd91V3HTTTdi4caNazyKRiPqbIs4ZhunfULlpWrdJ543H4+p/q1evxnXXXSemT58uHnroIdTV1XFwKcP8D8dxkM/nVRn2ZcuW4YorrsC0adPEs88+K6hyW01NjTLGUlBtIBBQ+i/9zcFtDMMwPU+hpCSm95BMJpHP5z3JXtlsFoZh4PbbbxeXXHKJqqxaX18PAKisrASwaUkgvRXqcU59vEkHcV0XiUQCjz76KI477jip6yR90XHuR7dJ5nI5lYVP2ffz588Xu+22m3j22WexbNky9T7K5Af6hn+EYZjypfd7kMoIvT8PCfI99tgDpml6FD/awBejDAohkMlkPH1kPv74Y4TD4T610d9nn30AABUVFUpBYAc601moJJKUEu+++25BZ3Nv5sADD1SbEz3yMhgMFq1Auq6LQCCg5t0jjzyCfD7fJwIMGKYz0Nyi7DYAqm8q/R0Oh5HNZhEKhdTG75e//KXYbbfdxI033ohvv/0WQHMkPr0HaN06gWGY/gcF1OjOO9L5g8EgstksYrEYVq5ciTPPPFPsv//+ePTRR1l+MP0e0nkjkQi+/fZbXHTRRdhrr73E7bffLoQQCIVCSs+vra31BJZSL00KqPX3QO8LFd4YhmEYpidIpVKIRCKq5zngLc3+97//XZx++unI5/MYMGAAmpqaAKCVzbyvEgwGVR94oMXpGwgElM3/3nvvxXe/+10JtGTzG4bRJ+6PHsCo4w8oDgQCKjs/Ho/DsiykUikce+yx4tJLL1W90WkPpbfDYhiG6QpYwnQSKt1OWWpAi/Nqiy22wBZbbAGgtbNuUzLQ4vG4+ltKiSVLlgh90S1naIFsCyEEttpqK2y33XZKeQgGg2wcZEoCzTPHcfD+++8LClzpLconKYH6XA+HwxBCYNCgQZg6dap6njJq6H3FKpA07yKRCL744gt8+umnQn+eYforhdYhKkVHf1M2KJV3l1LCtm3KhBMzZ87EAw88gLVr16pjZDIZhEKhVkFw1POsLVzXheM4fSL4h2EY75zW57VpmmoNzmazqrT0Rx99JC666CKx/fbbi3/84x9Ys2YNgGb5Q05APUOdegLqmKbZ6jm/A5FlDFNqXNdV45SwbbugrknObaBlnS00Jv/73//iV7/6FXbYYQdx9913iw0bNqCiosKzTuvQ+trR+OY9KMMwPQnZFvvrWqy3tiHHIT1megeUmEG/9TZF+XweDz/8sPj5z38O27aVrTscDquKbY7jKF1Vnwt6tdLeDAXWA637vruuiwEDBuCxxx7DSSedJKkEvt4XvVAv9N7gGwDgCWD0Q3YUeh3taTKZjOf1zzzzjDjppJPE1Vdfjfr6ehWUoB9H/zxCP3ZfSkZkGKZ7YAd6CSHhTArCpEmTJJWM64zDjoS7bdt44403UFdX12uczIWUf78D86ijjpKGYajrpHK5/XXTwJQOKtn++uuvo7GxUSlrvW1sUXQlAGVIPPLII0tyERTZ6TgOPv30UzUPOYKTYTqHEAKLFi0SZ599tpg2bZq46qqrsG7dOmUooAAfMgbQXASajQu6sZ82zZStymWcGaZv09a+obGxEStXrsRJJ50kdtttN3H99derqjGUvULrOFXE0o1VlN2uO+n1oDsy3DNMZ7AsC5ZlqTUtEAggFAp5dEvDMNTjbDarDO16L3Kq9ELzobGxEV999RWOP/54HHbYYeJPf/qT2LhxI8LhMEzTRFNTU68xIjMMwzBMf4OSPu644w5xwgknAGjWPfP5PKLRqGrxGQwGlX5LVVmj0WgPn33XQ3pROBzG7bffjhkzZkjSpRzHQTgc9pR0J2e8ZVmIxWLdf8LdDNlRamtr8ec//1nssMMO4rbbbkMikQDQPJYoK91xHHU/HcdRwTiO43j2Ov5AYoZhmEKwh6ST0AJfiEMOOaSVsWBzIGd5KBTCHXfc0Urg9xb8jnMqsXf88cer5/RIsN7m5GTKk3w+j8cee8xjmAN6x/iiea47/WkOHXPMMZ0+vn4PpJR48803PcZOhmE2H9rQhkIhfPXVV7j22mvF/vvvjyuuuAJLliwB0LzZjUajsG0buVxOBY9FIhFPqXj6O5fLwbIsT+Q6wzB9D39GuK4/Z7NZAMA333yDX/7yl2LnnXcWl156Kd5//31ks9lWGbi0ntu2rRyV4XC4YFsbcrozTGcIhUIIhUIqy4fKa1K1FsdxPEEcsVhMZVSZpqkM5zSON2zYgOeffx5nnXUWtt12W/HMM8+Ir7/+GkBLpYVwOAzDMHpFgDnDMAzTMXqLTKZvQP2+k8kknnnmGfHTn/5UPWdZFoQQSlcgvYCqt/UHhBCwbRumaaKmpgYvvvgiZsyYIck5TkH00WhUBcRSUALtD/oymUwGiUQCrusim83im2++wU9/+lMxffp0vPDCCx5bpn+fQ/oh6aiWZamWn9T2k2EYpi3YQ1IC/I4mIQSi0Sj233//NpW9YpVAMixQaddXXnlF9MYMWv169Szg6upqjB8/XpVnCgQCqpwlO/CYUpBKpTBnzhwB9E7DMGWcAs3nH4lEEIvFMG7cuJJ9Bjno5s2bpz6rt8kYhik3aJNGm9lAIIAvvvhC/P73vxff+c53xN57761KMLuuq6Lq9Wo2VNGGyi5Ho9GC5d8Zhum7kM5MGTmUWZFMJgEAX375Je68804xdepUccghh2D+/PmejAvqKxkKhZSjkpyY5NhkmcJ0BZQ5RhnooVAIhmEgGAx6MtB1nTMcDiOdTiMSiUBKiRtuuAETJkwQRx55pHjuuecEVXYLh8OIRCIIBoNqnOslThmGYZjeCzvP+yZUYS2VSkEIgTvvvFMcc8wxaj2ngHLDMNQeOh6Pq8qSfR1qEUsVpADgueeew8yZMyXQXL5dCIFcLgfHcdSeoK/0SO8I0hF1/0EkEsHChQvFEUccIbbbbjvxyiuvqEAEfcyQ05xsLH7bcH8YXwzDbD68wywxtICNGDECY8eObfX/TRXKZASIxWL44IMPkMvl2s16L3f81z9u3DhJxhU9Q70/LP5M9/Dtt99i9erVnlLlvQmKyAVaekGOHDkSNTU1JT12Y2MjPv30U6H3jWcYZvMhp3hFRYV6bJqmyiafN2+eGD9+vNh3331x00034YsvvgDQ4njXe/9R2WV6rrfqAAzDFAc5HXV9mBzepEtnMhn1P+onPW/ePLH//vuL3XffHZdffjk++OADtZ6TDkGGNnLIk6GSPqOv9Jhkeg4yWurjWA+g1h3dlHUGNI+/tWvXYvbs2TjuuOMwbNgwcdlll4kNGzYAaK4qlcvlEAgEYJom8vm8pywnHY9hGIbpG/irWDK9G70MO2WVv/jii+JnP/sZTNNENBpFY2Ojeq2eVd0fxgFVnqWAWdKjHnjgAXz/+9+XVFWTbAGkS9G96+vo/gQKqtB1w9WrV2PGjBlir732wnPPPaf2SoZhwDRNTyUD2gvZtq3aBTAMw7QFS4gSQBt13aj1ne98R1IZEP1nUxVAfYFYsGCB5zN7iwJB11yoF/ree++troMy7UgZ4BJ8TCn46KOPVHQm0PsMa2SEpHnhui723ntvWQoHOh1PSok5c+agoaGhJMdkGKZ5U5bL5VRP1kQioTZplD2azWYxd+5ccc0114jtt99eHH300Vi2bBkaGhrUpk7PQvdHUjMM0zfpaN8QDofhuq4q20glHSmzd/HixeKPf/yjmDp1qpg2bRpuvfVWfP311x5jkf/z6P39wQDHdC16JhSVcdeDpf1BYIFAAJ9//jl+9atfYfTo0eL4448XTz/9tKivr1djNRQKIZlMqj1lOBxGKBRSj/XWJwzDMEzvhPc5fZtcLqeCy0l3BYCbb75ZnHXWWaitrUVlZaXSgWOxGBoaGvqNc5MqsuZyOaVH5fN5VFVV4a9//SuOOeYYSffGMAw4jqN6n/eHEu4UYGAYBvL5vLKTBgIBuK6rstPfeecd8b3vfU+MGjVK3HzzzcpBns1mVcl2CsQ0DEO1C2AYhmmL/rEKdSGUce43bu2+++7q//7s6k2BFEjHcbBw4UI4jqOipnqzckkZLzNmzEAikQCAVk72/qIkMV3L66+/DgAeY3FvCT7RofkghMBxxx1XsvkRDAaRzWbxwAMPAODAFYYpFbZte5xV6XTaoy+kUilVri6bzcJ1XTz33HNi++23F1OnTsWZZ56J2bNnA2h2RlAmuu4sYxim7yKl9JQYJANRIBDwZOy6rquch1SSnQxCwWAQH330kbjwwgvF7rvvLmbOnIlf/OIX+Pzzz7F27VoVVEgVaWzbZj2AKRlk5NUd5rZtQwiB9evXY9asWaqv+aRJk8QNN9wg8vl8wWBXy7KQSqXUvDBNE5ZlKWNzPp+HbdsIh8PdeYkMwzBMF8CVKfsmwWAQTU1NiMfjAJpLkluWhWAwiKefflpcfPHFKmC8rq4OAFBVVQWgf1RIJH2f9KZsNqv+DofDePjhh3HsscdKavEK9D/7nX7tlKmvJxjW1NQov0Iul8PFF18sttxyS3Heeefh448/Rn19PYDm+6kHXlLlA4ZhmEJwmHYnIacv/Q4EAjAMA9ttt12H76X3tQcZyUKhEBYtWgQhBCzLQjKZRCqVKtVldAv6vaIMmcmTJ3uuUc8+18urMMzmkMvl8OGHHyoFSu8d3FsCUKi3I533wIEDsc8++xQlPzqCjpHL5fDCCy8IwzCUYZP+zzDM5qNXpiH0YLFCbSWCwSA+/fRTsWzZMvz1r3/FoEGDcMIJJ8jjjjsOEyZMwIABAzhKmmH6ONSnD2i7cg6VdSTnoR89cDAYDGLdunV45ZVXxGuvvYY///nP2GmnneQxxxyD/fbbD2PHjkV1dTVnnzMlwV89QUqJhoYGrFy5EmvWrMH999+P+fPni1WrVgFoblVGayFlEZFRlPRSMpDqfdP1NZQqv3GAGcMwDMOUJ9R2hUpr6wlj2WwWjzzyiLBtW957772orq5GY2MjKisrYZpmvwiQI/2J9gGUXU4Bs8lkEo8//jh+9KMfyUceeUQEAgEVPNgf9B/SEUkX9OuOQgjU1taq52h/tHHjRtx3333ivvvuw0477SRPOukkHHHEERgzZox6bWVlZQ9cEcMwvQV2oHcSWvDJQEB93kaMGOER7IUoxvnlui5CoRAaGxuxaNEiQQ76VCrVKxZJWsh0Z18oFIJpmjjllFMkRR6Ss5zuFzvPmWLQxxVldpIxORgMYsmSJfj0008FjUMyQveWMu7kPKcoVNM0MW3aNBmNRpHP5zvtRKMKGp988onn/iSTSTQ1NZXiEhimX1MoCEWXP/oaThtA+k3/q62txV133SXuvPNODBw4ELvttpvcbbfdcMopp2D48OGqigtlvNNnuK7bZjlbf5DaprSZode2pd/49SKGKYTeH5nK75Hhg4O3issmKRSA0xb66+jvjz76SCxevBg33ngjYrEYRo8eLWfMmIFDDjkEu+66q6filT7nSS8B0GqvQ1ns4XC4oCyQUsKyLBiGwZWmOkFHc6Qjea6/3/+aQjKexoy/9Lque+vYto1QKIRsNotXXnkFzzzzDN577z2sWbNG5HI55HI5z+v1sqN6azT/Oen/99NbdHuGYZj2oP05ycCObIp9DVqTaF9DrTqAFtsi07vRAzz99mwpJWbNmiVyuZx84oknUFFRoZznpUggKXf069P36mQPJP3s5ptvRkNDg3z++ecF2dcjkUjBgNq+RFv2XHqs67dtyYqPPvpILFq0CNdddx222WYbue++++K73/0upk6dqqoc6fquaZqefQsFdvp1YqBZdyWfkH4OevAnwHYSpnwh+4JuV2SaYQd6JykkAEOhECoqKkqi6NLxqQy1Pnj9/QvLEdd1EY1GkcvlIKWEvrhPnz69p0+P6eX4qz/QPCRl5tlnn1XlHYEWY1xvMdA7jqPmD9BcxnnatGmqXGspEEJg4cKF6rFhGGhqagJlozMM0zPQHCRHeCAQwIYNG/Cvf/1LzJ49G7/97W8xZswY7LnnnnLffffFxIkTMXToUAwcOLCVDuI4jqekPFXjIMdHIUcLzX///ztysnMFC6ZYqASfvzKMnn3NdA10j23bRmNjIxobG7F27Vrx3nvv4ZprrsGIESMwZcoUOX36dGy77bYYNWoURo8ejZqaGtV2IhaLqSpSlCUTCARUhpBuPKLvVv9/IQpV7Cjmdf2Njgxvhf6vO6F1Q57fuOeX4X4jYaHn8/k8vv32W3zzzTfYsGED3n77bcyfPx/vv/++cBwH4XBYBVcwDMMwHUNrJWWeUguXvr7+ka3QMAxPgK9u62H6LlJKZDIZPPPMM+L888+XN910k8rC7i02vK6E7sHAgQPxz3/+E0cccYR8+eWXRTAY7PPO81JgGIZKNKirq8MHH3wgPvjgAzzwwAMYPHgwfvCDH8hJkybhO9/5DoYMGYJ4PK5kMQVy6AkKJKNoXFJAOAWFk27tuq6nHa9OIV2cYXoCvWI0OdKpejTbZtiBXnKklIjFYqiuri7J8UhJ/Mc//qGyUXtbFq1+nnpGBDvQmVJRKBsym816+geTI4pe31vQM3GSySSmTJlSMsWKFsSXX35Zbcjp86hvM8MwPYNuJPLPRZqny5Ytw/Lly8WTTz4J27YRjUax4447yilTpuAHP/gBhgwZgmHDhnlapFAGKPVT1qGec0KIVtnr+gZRl7mFehT2hwwBpvMYhoF4PK4qx5BRiNeerse/CQ4Gg8rJmc/nsWbNGsyaNUvMmjULiURCOb4nTpwoJ0+ejBNOOAGjRo3ClltuiVAopAxCrusil8shHA6rEty6wd/vVKc9wab2Ou3v8qUjPVY3xLUX/ETP6cY/eo72nIZheJzq+XwehmHgyy+/xFtvvYU333wTixYtwjfffCMaGxs985fGja6DcwYhwzBM21ArCtM0IaX0yGCg769/lCRAdolQKATbtpWuyPR9EokEstks7rvvPrFs2TL5yiuvIJVKIZlM9vnxXwy0lw+FQnj22Wcxc+ZM+eabbwoKamXaRtdRdcd4bW0t6uvrccUVVwghBMLhMEaNGoVDDz1Unnjiidh5550RiURalY+nvY6OvzIXVVqj70ff+5CeXiibnWG6G30sUxCI4zgsV/4HO9BLjOu6qK6uRlVVVUmOR8J3wYIFwm8A6Q3GByo7TX/bto1EIoFIJIIRI0b08NkxvZ1CDhvKstywYQO++uorEYlEPIa73pRZHQgEYJqmMm4KIbDtttuW/HPee+89QZ9BxlKOYGWYnoU2WIZhKEcGPaaAOnJ4U5WKVCqFt956S7zzzju45ZZbUF1djS222EKOHDkSY8aMwcSJE7HttttiyJAhGDNmDMLhMMLhsNI19E2g3+FVTHl3gjMEmI6wLAvhcNizKSMjKY+d7oHKopqmqXpPEnrFnnQ6rZ6fP3+++PDDD3HLLbcgGo1i6NCh2GqrreSYMWMwZswYjB49GkOGDMHIkSNRWVmJmpoaxONxJRNM01TVqfzo+xrd+KSPBy592ExH11/IEKc7yfXyk/6sPlpbamtrsWrVKqxcuRIrV67E119/jeXLl2P9+vVYtGiRME1TVRgjqNUYBXQ5jqP2gVR+lY0wDMMw7ROPxz2ly4Fm2UyOmL4M6SXUB5qcXOS46g02UGbzqaio8LQSfOONN8Rpp50mH3zwQdUCqD+jZ4eS3fPll1/G0UcfLZ9//vn+rRwXAdmGdf2UINkSCoUQCATw5Zdf4pZbbhG33HILhg0bhiFDhsjJkydj6623xvbbb49tttkGw4YNQ2VlJSKRiLKV0F7W366KAoIKwXtfplzIZDIqwSEQCCidg+yP/Zn+vfqUAH/UvpQSw4cPl6Xs0ZJOp1FbW9sqk7s3QIb/QCCgSsZmMhkccsghspDxjGE2BX/Gkj7nvvjiC9TW1qpxB8CTBdWbNmBSSkSjUWy//fZy1KhRJeuFFgwG8cYbb2DDhg2ee9ObggwYpi9DckqvnkHlkv3QZo8cVABQV1eHhoYGsWTJkoLyrrKyEttuu62cNGkSJk2ahO233x5jx47F4MGDVW/1thznnckeZRgqzdnY2IiamhrU1tYC6D36bV9AlyN6hQq95Lr+fdDGOZPJIBAIIJfLYcWKFfj222/Fu+++WzDwrrKyEsOGDcPYsWPlpEmTMGHCBAwfPhzf+c53EIlEEIvFlDFJ36RTRQIABWUMjxN4viP/XtSvI/r/bxgGamtrsWLFCixduhSff/45Pv30UyxduhTr1q0TX3/9tXLWkLFWNwq2VUZYX69yuZxygOiOc9YxGYZh2icWi6Gurk61RtGrgfSH9U93PFHZZNM0e5X9htk8mpqa1PdcWVmJxsZGPPTQQ2LNmjVy1qxZ/d6BTlnPRD6fRyQSwaxZs3DsscfK5557jjfj7aDvVQq1qLNtWznWKUPcdV2sWbMGGzZsEJ988gkAr75bXV2NyZMnK3vKdttth0mTJmHAgAHI5XJIp9MIh8NIJpMe/beQ/YRtKUxPQtUXaBw2NjYiEonw2vs/+vfqUwL0rE1i9OjRAJqFamcjRKWUWL9+fSsDem+BFijXdZXhREqJH/7wh30+epbpenQHDuCdc/PmzfMYYAGoEiRAS3+ackY/v1wuh/PPPx9AiyG0FArWgw8+6FkQDcNALpfjCDOG6WH0Hl0EOZgo6lx/rDvDotEoLMtq9X5dXkopkU6nsWjRIvGf//zH87pgMIiqqiqEQiFEo1EkEgmZSCQQj8cRjUZhGIYy5FF0qr9XOvfwYtqDHHKO4yjnOY3hSCTCVVC6GL8TU1/vKeiVvgM9U10IgUgkoqpe0PME6VbkYKX+6p9//rn417/+1eocksmkcqKHQiFEIhEZDocxaNAgT3lDknX0HAX49FdIDyQZr/9Qpj8ZAbPZLDKZDDKZjMjlcqrvvb+sOpXH9e8zC7VVaEt/JvmfTCbR1NTkaRlCx2XdkmEYpn2WL1+OX//612pNpV6km1INqrdC6xvtM1asWKH0DA6+6vskEgmk02mEQiE0NjYCaNYXX3vtNXH00UfLgQMH9vAZ9izk5CXHOdkEE4mE0s2ZjtHtxzoU1KsHnpKt1O/8pr1UXV0dXnvtNTF37lzPayKRCAYMGIDq6mpZUVGBcDis2mJRX2n6oYpQ5W6fZvo2lPxK+/hgMIj33ntP8Lhshh3oJYIWLiklRo0aBaB00UO1tbWqlGtvcp4T5Igjg0lVVRX22WefHj4rpi9ArQzIUUPzo7GxEc8//zyAlihNPaMK6F0bsFAohFgshmOPPVYtZKWQBQ0NDZg7d67Qgwm4PCrDlAcko/ToZ90hTtkY9JjkAvUgLuTA1jeDQNuODNd1lVPzf7LAIxAKyR9/Njo7SZhioNKcuo7rL6nHlB6SL6FQSOnpFMBAfdApAp0c6TS/yUBHjnXLslplQ+sl4PWgHb8e1tDQ4CnVKZpR5+LvEUjH6u9jhOS9/562hV+n8wcx+4Ot9Awv/XP8fdLp/36ampqUcdF1XeX4KfZ8GYZh+iuGYcA0TTz66KNKcJPO3x+IRqMeRyDpAP59D9M30dsGEWTHe/nll9lAhZY5Qq2wAN53F4s/+Yqeo31GoSp/VInJcRwlh2ivE41G1V6J2iPp+9mNGzdi/fr17IBkeg16IAeNZ3Kq9yYfSlfADvQSQoOrpqZGPS7FMbPZLHK5HAzD8BiUeoMBQjf8A81Glp133llWVVWpfq4M0xkK9casq6vDhx9+KCgqkJTu3li+PRAIwLIs7LbbbjIajZbUwb127Vo0NjZ6DN26YsgwTM8RCoWUY4oCgfTqE5QNCrSUXdblgn9TqDtAdB1Cf0+hss06+vOFZFBvkatMz0PrjGmarSrC9Ab9trdD89ffEkLfKJMeQFlgJI8oE5zeR32vqeqFfnzAKxfICAW09HPVdZBC2c/+Sl9Ma0NpMSXuCwWR6t8F4TeQFMp4bM8Rrp+DPrb0qlH8fTIMwxTGtu1WTmS9pHBf15HounXdQw/eY/o+sVgM2WwWgDegojfZ8LoKqhap6+lA/5ANpaCQ/qrvRXR0nZX+T/tWPWkBgHLA+23TekKErv+2Vb6dAyGYnkavTEsVL/2B1v0VdqB3EjJYkwA1DAODBg0C0GyM6GyPFtd1kUqlEA6HPcK5tyyOZDyhSReJRDB9+vSePi2mD0HRgMFgELZtwzAMvPjiiwBaDIT++dKbhL/rukgkEpg0aRJs21Y93YtpgUDZ+ZZlqXJEekb+J598gnQ67VkkdQM4wzA9hz8CWt9QFXJ0t+XQKLQpLBR41BbFONMZZlPRjT5sLOh+OprXuh7gjzb3f1+FNtXtHb+t6HWWKZtPR8FPbVFo7hX6LjfluO29ljPQGYZhOqYtZ3F/kp+6rsC2if4FOc8B71zgcdAyL4rVu5nNpy2dtRjduaNjba7ezjDdRVuypj/DDSpLjJQS8XgcQOlKIOvlz/XP6S2Ew2G4rotoNIp8Po+99toL6XSa+6MynUbvZ57JZBCNRtHY2Ih33323h8+sdBiGgXQ6jenTpysneLERpiSD6H30HAW1vP76657SrP73MQzDMAzDMAzDMAzDMAzDMAzD9DfYg1kC/P1EE4kEgNKVcLdtu1UJvFIdv6uJRCKeklORSATbb7+9ukcM0xmCwaCKUI3H4yqA5cMPP+zhMys9++yzj+dxMZFghcp1UnkhAPjXv/7V3Nz4fyWFKCChNwXoMAzDMAzDMAzDMAzDMAzDMAzDlBJ2oHcBkUikZMfy94nrbVmi+XwegUBAOTrj8Ti22GILpNPpnj41po9gGIZy+GazWSxZsgSff/656A3zoyMogGbHHXeUI0aMAADVB6yYCg76PdBbPxiGgUWLFmHp0qXqeb0EK5dpYRiGYRiGYRiGYRiGYRiGYRimv8IO9E5CDirK4ARasje5RHkz8XgcjuNACIG6ujrcfPPNSCQSrfq7MszmIKWEEAKZTAZ/+9vfcOCBBwrbtksayNLTnH766Uq+UAZ5MQECukwKBAIwTVPJp2eeeQZAc4sFP67r9ooAHYZhGIZhGIZhGIZhGIZhGIZhmFLDHt5OUigjnEpKlwrDMJTTTC+t3BvKLBuGgVQqBaC5D7MQApdddplYvHixpy8zw2wu4XAY2WwWZ555Js455xyxbt06GIaBXC7X06fWaaSUiMViOProo1XASTAY3OTj6L3iSU7NnTsXANRx/VntvUG+MAzDMAzDMAzDMAzDMAzDMAzDlBp2oHcScjJJKVWWZ319fUk/IxQKKeczgFaZ7uWMfo6maUIIgWAwiKOOOkqsXr26B8+M6QtYloVFixbhgAMOwN///ndRUVEBoCXjui+w9dZbyxEjRniuh/qZF4PjOMrpbhgGAKCurg7Lli0TwWBQVYfwt4tgGIZhGIZhGIZhGIZhGIZhGIbpj/QND1MP4s8Il1IilUrBdd2SObiDwaByfBG9pbwyOeQo89V1XZimiWXLluGKK67o4bNjejsvv/wyDjjgALFgwQIBAE1NTQCanca9IcCkIwzDwOjRo+G6LgzDgGmam3wM3TlOvc5XrlyJ9evXK7kSCoU898svbxiGYRiGYRiGYRiGYRiGYRiGYfoL7EAvAf6yx7W1tQBK4+SWUqK6uhqBQEA5o13XRSAQ6BUZtuSU0x2aVE76//2//yeuueYa5dSj5wEgnU53/8kyPYLuuLUsS42DQg5wKjeeTqdx6aWX4phjjhF1dXUFX9tbHOjUngFolhnUkzwYDMK2bRx66KHKAR4Oh5HP5zfJwU33gfqaSynxz3/+E6ZpIp/PA4CnNzqwaRnuDMMwDMMwDMMwDMMwDMMwDMMwfYny98D2IsgJ9s0335TMeSeEQEVFhcfBRs60vlBu+a677hJvv/02AoEAHMdRDr1EItFrHKDM5uPPFA8Gg6rcuJRSBVLQ71AohE8//RSnn346brjhBqG3UOitUOUKoNmZTs5rCiTYa6+9YBiGehyJRFQgQTEEg0Fks1kYhqE+59lnn+0T8oNhGIZhGIZhGIZhGIZhGIZhGKbUsAO9k+hZ5vT3kiVLSvoZNTU1iEQiAJqdYYFAoFc7DHXWrFmDww47TKxbtw6hUAiRSEQ5S/vKNTJtQ6X9AahKBIRt20gkEgCgsrLffvttHHnkkeLpp58W9J6+Mk6oogRligPA6NGjseOOOwIoLGuKwXEcxGIx9b7ly5fjP//5T+/oAcEwDMMwDMMwDMMwDMMwDMMwDNPNsAO9k+jOO3L+LV++XPj/1xkqKysxdOhQWcpjlhPZbBZnn322yrBNJBKwbbtXlKhnOo/jOHAcB0IIT2nycDissrHz+TxuuukmHHvsseKLL75Q5cypr3chStFCoTugjHu9jUEoFAIAHH/88RJoLrFuGAYsy4KU0pOR3hHUN92yLOTzecybN8/zuQzDMAzDMAzDMAzDMAzDMAzDMEwL7KEsAVRWnWhsbGzVU7gzhMNh7LDDDgCanY19qfRyJBKBaZqYPXu2uO2221T/+L4YKMC0je5ENk1TlXY3DAN1dXU455xzcOmll4q1a9eqKgzkGO5rCCGUc/yII46A67oqmER3ehcTYOK6LmKxGFzXVU75t956y+OsZxiGYRiGYRiGYRiGYRiGYRiGYVpgB3oJkFIqZxY5v+rq6kqaQb3ffvup7Fz983o71PM8l8vhF7/4hXj//fcBtGTgMn0fPevccRyEQiFV2n3JkiXYd9998dhjjwkppZpfoVCowzHSW4IwHMdR94DaMziOg5qaGowaNQqBQEBlnAcCAXUPismwp3tg2zaklIhEIvjwww+79HoYhmEYhmEYhmEYhmEYhmEYhmF6M33DC9vD6GWkyfn1zTfflOz4tm3jgAMOQDKZVM/1FQc6XUcikYDjODj99NNFQ0NDD58V011QpjnQPHdCoRCEEFi3bh1eeukl7LHHHmLZsmVCSolwOAxyoufzeViW1cNnXxromgDvvJ40aZKsrKz0vE7/u5gAgUAgAMdxEA6Hkc/nUVdXh6VLlwqAg1QYhmEYhmEYhmEYhmEYhmEYhmEK0Te8sD0IObxc11XllW3bxrp160r2GY7jYOutt0Y8Hlef11cc6K7rIhqNIp1OQ0qJ+vp6HHzwwaqUO9O3ofYHFHgCAOvWrcOdd96Jo48+WjQ0NCCVSiEajapqBUKIPjP+w+EwAKi2DORINwwD22+/PaqrqwF4e6DT/4txoAshVB/5aDSK559/Hk1NTSW/DoZhGIZhGIZhGIZhGIZhGIZhmL5C3/BC9SDk+AqHw3AcB5FIBPl8HsuXLwcAT3atbdue/uXF9DLXHfPTpk2T9B5yqPUFyGkYDAaRzWbx3nvvib/85S89fFZMdxAIBJBOpyGEgGEY+Oqrr3D66afj6quvFnqGeS6XU3+7rlvU3OkNUB93khNUpl1KiRNOOEG9jhztetZ4sUEEek/1u+66CwBQUVHRZzL4GYZhGIZhGIZhGIZhGIZhGIZhSknf8MCWAbpjGwA++OADAC3OYXIQ6hTTwzgQCCAQCMB1Xey999544YUXlPOcPqs3EwqFkM1mEY1GkcvlEAwGIaXEHXfcIbbZZhv5wx/+sKdPkelChBBIJBJwXRcffPABDj30UNHU1IRgMKicvn2dcDgM0zRRVVUFal8watQoTJ06tdPHptL3VBVj4cKFIhwOo6mpSWX+MwzDMAzDMAzDMAzDMAzDMAzDMC2wA70E6M4+KSWCwSDeeust0fxQtnKUu66rSlcXi23b2HvvvVUmLpVl7u1QFiwFINB9rKurw9VXXy1qa2vZw9eHaWxsxKBBg/D555/jtttuE1VVVX0iMGRTsCwLoVAIDQ0NqoLF0UcfLSORSKePTfLHMAwsWLAApmmqihbsQGcYhmEYhmEYhmEYhmEYhmEYhmkNO9BLBDmq6PeKFSuwcuVKjBgxYrMc5gS9NxwOY8yYMRg+fDi+/fZbuK6LWCyGbDbbBVfTvYRCIZimqTJxAaC6uhpfffUVfvazn236TWN6DeTMdV0X4XAYDQ0NCAQCCIVCcF23X5QZF0J4rjMSiWD//feH4zjq/mwuuoN8wYIFMAwDtm2rqhYMwzAMwzAMwzAMwzAMwzAMwzCMF+6BXgLIEUXOLtu24TgO5s6dC6B1r+JNcaQHAgGVbV5RUYGLLrpIUj/kvuA8j0ajynlomiZisRiCwSDq6uoQj8dV4AH/9M0fx3HgOA6klGqcBwIBWJbVb5znJD8o+zwcDmPixImddp4DLbJJSolFixbBtm0VnMAwDMMwDMMwDMMwDMMwDMMwDMO0hh3oJYCyPPVsz2AwiJdeekk9Jqc5ZajrjrOO0B3wZ5xxBsLhMEKhUClOvcehku1UrjqbzXqykqWU/NOHf4DmCgThcFjNB9u24bpuq8CTvgqNd6q+cMABB8htttmmJMcmOZHJZPD+++8LoEUW9Zf7yzAMwzAMwzAMwzAMwzAMwzAMsylwCfcSIERz6XbdIW7bNj788EPU19ejoqJCOcnIgV4srut6MtsHDhyIPfbYQ7722muiL5RhpixjKaUqK23btipPz06+vo2/THtFRQWampp68Iy6FyklkskkGhoaVBDBFVdcgUAgUJIS7sSrr76KtWvXwjAM5ajXA34YhmEYhmEYhmEYhmEYhmEYhmGYZtiBXgLIga5n1FqWhXXr1ona2loZCoWQSCQAwJNZW4xz2HEcBAIB5WAGgFNOOQX//ve/u+hquh+993kkEoFt28hms+o+Mn2XYDCoqhCEQiGP87y/OHip77tt29hjjz3kLrvsAqA0GeKmaSIcDuOvf/0rgsGgOibJLIZhGIZhGIZhGIZhGIZhGIZhGMYLp/eWAH8WODl9a2trMX/+fCQSCfWcnlFaTPY49SvWnfQnnngihg8fDiGE53jJZFL9vSlZ7j0NOc8BIJ/PK4cqO8/7PvRdA62/7/7k4KVAghNPPFE9V+wc1u+hX6YYhoENGzZg/vz5AmiZa1zZgWEYhmEYhmEYhmEYhmEYhmEYpjDsRelinnjiCQDNjiyg2dlFDi/d8dUe5Din3umhUAi/+c1vpGEYqsyzEAKpVEq9RkpZsvLPDMN0HVRpYdCgQTj88MMBAKlUqqj36vNcSgnHceC6rgo+kFJi8eLF6n9EbwqwYRiGYRiGYRiGYRiGYRiGYRiG6U7Ygd7FzJ49W3zxxRcqM5TKsQMo2sEdDAY9JdyFEDjhhBMwevRoBINBRCIR5WCnv6mHMsMw5Q3Jg+uvv16OHj0aQHM1iWIqMPjneCgUQiAQUA7yYDCI2bNnI51OA2hxnLNsYBiGYRiGYRiGYRiGYRiGYRiGKQw70LsY13Xx3HPPqSzyQCCgstGL7YEOtDi+bNuGEALRaBQ//vGPpeM4yOfzAJqdZblcDkBzL3GGYcqfYDCICRMmyFNPPRUAkMvlIKVEKBQq6r1Ac/l7f1a5lBK5XA4vv/yycsbTMfWAHIZhGIZhGIZhGIZhGIZhGIZhGKYF9qB0MaFQCE8++SQMw4AQArZtA4CnzHJ76E4xy7LUe8LhMH76059iwoQJkh7TsYUQyGazXMKdYcocwzCQz+dxwQUXqCoVkUikqOxzoEU+6LLENE31+PXXX8fHH3+shIjeI70/9ZhnGIZhGIZhGIZhGIZhGIZhGIYpFnagdzG2bePjjz8Wy5cvB+B1YBVDIBCA67oQQiAYDCIUCsG2bQQCAUQiEVx//fUqSz0QCKhy7wCXaWaYcse2bey7777yxBNPhGEYqsJEOBzepBLuVNXCX7Hi//2//wfHcZBMJtXn0f/Zgc4wDMMwDMMwDMMwDMMwDMMwDNMadqB3MVJKmKaJO+64A5Zlecq3+0sut4XePx1ozjAFgKamJsycORN77723pOfIgcYl3Bmm/KmursaNN96I6upqCCGUfLBtu6gS7iQbSJaQ8x0APv30U8ydO1cAHEzDMAzDMAzDMAzDMAzDMAzDMAxTLOxA7wZCoRD+8pe/iDVr1mx232HqoS6lRDweBwBUVFQgGAziwQcfxKhRozzZ7dQXnWGY8uW4446TkydPVo9zuRxs24ZhGEVliJOT3V/ZIp1OY968eaivr0cwGEQ2m/W8XkqpnPUMwzAMwzAMwzAMwzAMwzAMwzBMC+xA7wby+Txc18Xs2bORSqXU81ROuSOofzr9+Nlqq61w0UUXyWg0qp7rKANdCLHZznyGYTYPPat80qRJ8tZbb4VpmipDPBqNbpJjm5zsgUAAjuOoOe26Lq677jphWZYn+1wvC1+s/GEYhmEYhmEYhmEYhmEYhmEYhulPsAe1G6DSzHfeeSeSySSklMjlciXLAM1kMrj44oux7777SqDZeZ7P55UTvZDjXUq5yf3YGYbZdCorK9XflmUhGo0iEongwQcfhGEYCAaDnQpmyeVyEEIgGAyqz3jsscfw9ddfd/rcGYZhGIZhGIZhGIZhGIZhGIZh+hvsQO9ihBAqS/Sjjz4S//jHPyCEKGlPYnKcPfHEE9huu+0klW/P5/Mex3lbGewMw3QdjY2NEEIoR3oul8Nvf/tbuf322ysH+ubOSyEEotGokieO40BKiQcffJDnOsMwDMMwDMMwDMMwDMMwDMMwDFN+kHObnNfDhw9HKpWSrutKx3FkZ8lms1JKKW3blvl8Xr799tsyEokUdJ61VwaeYZiuIRKJKDkAAGeccYY0TbPTc1+f/5ZlqefeeOMNye0Zug+Sp4FAAI8++qj6HlzXLeo7PPfcc6V+HJbRDMMwDMMwDMMwDMMwDMMwDNOzsJeli3EcR2WhSynx7bff4vnnn4cQApQp3hmi0SiklAgGgwgGg9hhhx1www03yFAo5Om3DLT0S2YYpnsIBAKeShATJ06U1113HUKhUKsqFJszPyn73DAMuK6LNWvW4Oqrr+b2DAzDMAzDMAzDMAzDMAzDMAzDMJsJO9C7AT371DAM3HzzzchkMojFYiU5PjnLXNdFIpHAqaeeimOOOUZallWw9zlnODJM90BBLK7rYtKkSXLx4sUYOHAgHMdBMBhUgTWdCW6xLAuu6yIQCODxxx/HnDlzRGf7qjMMwzAMwzAMwzAMwzAMwzAMw/RX2MPSxQQCAeXgjsVisG0bCxYsEPfcc09Jju84jnKUhUIhpNNpVFZW4tZbb8V2220nQ6GQx4HPMEz3kc/nEQgEEIvFcN9996lqFITeVmFzglry+TxCoRCEEDBNE8888wyAZrnAWegMwzAMwzAMwzAMwzAMwzAMwzBMWaI7xgKBAAKBAIYMGYJly5aVog2y6qWeyWSklM19kV3Xlf/5z39kPB5HOBz29NcNBAKcgc4w3UA4HMaWW26JpUuXSsdx1Fwtpj92sT20pWzugf6nP/1JAlABNYZh9Oi19xe4BzrDMAzDMAzDMAzDMAzDMAzD9C04A70bkFrGaSgUguu6aGxsxG233QaguQRzNptVfxPFZpCSw4xKwkejUQghsNNOO+G6666TpmlCSolAIIBgMKiOyyWeGaZ06C0ZkskkAGDAgAF49tln5ZgxY1TwCvVElx2UbRdCqD7p/n7pupxIp9NYunQpfv/73wugRd7438MwDMMwDMMwDMMwDMMwDMMwDMMwPQ71QKYy6oZhqOzCqqoqzJ49W0oppW3b0rZtaVnWJmWpFsOPfvQjqWejRqPR7r8RDNMHoXlVU1MDoGW+A8DEiRPlBx98oOahaZpqrhc7v/XXpFIp9TidTksppczn81JKKc877zwJeOUM0z1wBjrDMAzDMAzDMAzDMAzDMAzDMMxmEA6H1d+6A3vPPfeUqVRKSillLpdTTjHXdZWjrbN88803cuzYscq5Rpnn7KRhmNIRCoVgGAYCgQCmT58um5qa1BzMZrPqb5rXlmV1OHcpmEbKZoes/pjkxUMPPSQHDBigzoPnd/fCDnSGYRiGYRiGYRiGYRiGYRiGYZhNgBznsVhMObCB5kxR+t/111+vslPJ8aJnoncGy7JUP/SamhrE4/EeuQ8M0xchh3kkEgHQ7Pw89dRT5YYNG9T81ed2Pp9XATKbOo8L8eWXX8oxY8YAgDoHcqDr8obpOtiBzjAMwzAMwzAMwzAMwzAMwzAMswn4+4z7HSPBYBDBYBBvvvmmcqhQtmqpSrhL2eyAe/DBByXgLTPNMExpCIVCuOOOO9p0oOqO82Kyz/X36b8dx5GZTEZKKeWpp54qdRlDpdvZed59sAOdYRiGYRiGYRiGYRiGYRiGYRhmE9GdIYZheMq5EzvttJNsbGxU5Z1LkX1ObNy4UUop5YYNG5SzBmAnG8N0FiEEQqEQJkyYIGfPnq3mLwXB5HI51Y5Bz0TPZDJFz3F6HTnQiTvvvFP6s86Z7ocd6AzDMAzDMAzDMAzDMAzDMAzDMJtIPB5X5ZXb+j8A/PjHP5au68r6+nop5aZlqRZLOp2WkydPljU1Nd11+QzTZ4lEIthpp53kmjVrpJTS0/fcj17SXXemtwe9R3e2W5YlP/jgA7nFFluo84hGo6qyBGWhc6WJ7oEd6AzDMAzDMAzDMAzDMAzDMAzDMJuAP/ucIOeW3+l1//33SylbMlhLQTabVc4cx3Hk//3f/0l2rjFM57niiitkXV2dx2Hquq6av+Qo152phZzi7UGvs21b2rYtN27cKHfeeWcJNDtt9UoSXMK9+2EHOsMwDMMwDMMwDMMwDMMwDMMwTAnxl2AePHgw/vvf/yoHDJWEbmxsVA4Xem5TeqSTE47e89xzz3l6J5PDJhqNdv9NYJgeJBQKKcdzIBBQc4Gc0BRsojult956azz00ENFz7+2oLmsY5qmmvv+Oe44jjz++ONlMpns5rvEtAU70BmGYRiGYRiGYRiGYRiGYRiGYUoM9UQXQiAcDmPMmDH46quvlAOGMlzT6XQrZ1pHUBl4PQNdSinXrFkjr7zySuk/B6DZqc89lZn+ALVPoF7mBM0HyvCm+VBVVYWJEyfKTz/9tCjnaDGYpqmqRPjnNDnYLcuSjuPIyy67TM1ZvaIF03OwA51hGIZhGIZhGIZhGIZhGIZhGKYLSCQSAFqcKD/+8Y+llFLmcjkppbek+6b0UNbLStN7idWrV8ujjjrK45ArlJXOMH0ZPQMdaJ6LeiUGmhOVlZU44YQTVL/zUqEHxliWJV3Xla7rylQq5XGoP/TQQxJozoQPBoM8P8sEdqAzDMMwDMMwDMMwDMMwDMMwDMOUEMo6JwzDgGEYiEQi+NOf/tTKwWbbtsoqL1T+uS30su+6E3358uVyiy22QCgU8mTgcgY601/QxzoFsgDN7QwMw1AO9htvvFHNI9u2ZT6fL3r+FTM3pWwJmNEfO44j33zzTWkYhkdW6H8zPQc70BmGYRiGYRiGYRiGYRiGYRiGYUoMZb9GIhFPJmxNTQ3mz5+vslBt25aZTKag460j9ExWx3E8mekffvih3GqrrTznw73Qmf5AW0Ejev/zkSNH4p133vEEnvjbKXQWx3E8QS66c/6ll16SNTU1EEKoeamfN9OzsAOdYRiGYRiGYRiGYRiGYRiGYRimC6Dy6fqPYRjYfvvtZUNDQ6se5sU68Ao5zulHyhYn/DvvvCPj8bjHgc89lpn+gN66IBAIKOelYRjYaaedZENDg2dOUQWIVCpV1BwsZn7qzvl8Pq/m56JFi2QikUAsFlPnW1lZ2SP3iSkMO9AZhmEYhmEYhmEYhmEYhmEYpm/BdbrLgMrKSti2Ddd1PT+2beO///2vOOOMM2BZFgDAdV1IKRGNRuG6bofH1rNqXdeF4zgAACmbW58Hg0Fks1lMnToVs2fPlkOGDAHQXB7atu1SXyrDlBWGYcBxHLiui0AggEQiASklampqcMEFF8h33nnHU43BcRyVna6Xe99caH7SfHQcB+FwGEIIvP322zjiiCNELpeDaZrqPY2NjQDAVSIYhmEYhmEYhmEYhmEYhmEYhmGYvgc54+LxuHpOCIFIJAIAKvP07rvvVpmvevn1Tcly1V/vum7B3svPP/+8rKqq8mS8MkxfJhQKqfkGAOPGjcO9996r5oZeWt227VbVIDoDZZ7T3DZNU7quK+fPny+rq6sBtGQmh8NhVbpdP1+mZ+EMdIZhGIZhGIZhGIZhGIZhGIZhmG4mEAggmUxi9uzZMp/PtyrLbtu2csDpjhu9j3Jb6Meqr6+XUkq5cOFCOWLECPX5eklroCXzta0S7+wAYsoFClDRy7TTc4VeN3XqVPnFF194epJ3Br00u+M4ap7S3KT5Z9u2+rw5c+bIAQMG8BzqJbADnWEYhmEYhmEYhmEYhmEYhmEYphshp59hGBg3bhyo77LjOKqnOWHbtjRNc5MyY+m15NAjB98XX3whd999dwl4S0X7+0UbhqEcPsFgUD1mmHJAd5pT9jbQUtkhEokgEAggGAzilFNOkStWrPAEo5QCy7LU/NId6oV6qd93332SzlE/X6Z8YQc6wzAMwzAMwzAMwzAMwzAMwzBMN0LOa/q99957y1wupxzfuVxOWpbVypmeTqc3ycmXzWbV31TOfcWKFfL444+XQHP56Gg02sqpp2fzCiE8Pdf1vxmmJ9GDPqh3uR4Y8uijj8q6ujo1B5qamjZp/hRLJpMp6FjNZDLy/PPPlwCQTCa5v3kvgh3oDMMwDMMwDMMwDMMwDMMwDMMw3UxFRQWAlpLpv/vd76SUXqe3lN5y7Hqma3v4S1XTMfRS07fddpskpyPQ4uhprw8zZaczTE+iZ55HIhE1dikDfdddd5VvvfWWcnjqc4ECSToDzSN/VjvNT9u2ZV1dnTzllFNkOBz2nHs8Hu/em8VsFuxAZxiGYRiGYRiGYRiGYRiGYRiG6UbISU0O6UAggHA4jHnz5kkpmx3cutNPzzwvppS767oeJ7pt28rxQw56y7Lk0qVL5aRJk2QymQTg7X8eCoXgd/6xA4gpB/xBHJSJLoTAD3/4Q5nP52Umk1HzgTLPqeR6qaA5Zdu2p//5Z599JrfYYgsAzc5+dpr3PtiBzjAMwzAMwzAMwzAMwzAMwzAM080YhtEq23vrrbfG8uXLlVNOzzgnx02xWehSNjvL6X3pdFo5+fQs9zVr1sjLL79cDho0CIC3fHsgEPD0QmcHEFNuhMNhGIaBXXbZRT7++OOt5ofjOJ7nSpGBruO6rjp+NpuVd955p9x6660BeMvJk9OfKzj0DtiBzjAMwzAMwzAMwzAMwzAMwzAM00PEYjEEg0FEo1EEAgFMnz5dNjY2Sim9zvLO9D/X0ftA61nuH374odxvv/1kOBxulTFLWfIMUw6EQiHljIxGo7jwwgtVr3PLslSgSCaTUQ7zTQk86QgKbtHn2NKlS+Xvf/97SQEoVE6eqjjQY6Z3wA50hmEYhmEYhmEYhmEYhmEYhmGYboQyU6mPMyGEgGEY+MlPfiJra2s9jr+2+i635eAjLMtS5dz153VHEJW7rq+vl88//7ycNGmSpB7t/vPUM9QZpqdIJpM455xz5CeffCKlbJ1pruO6rvrR58Dm4p+LX3/9tZw5c6bUz88wjILOUw5E6R2wA51hGIZhGIZhGIZhGIZhGIZhGKaMSCaT+Otf/6qyZykjXcqWPs66I8eyrKIc65vCHXfcIadMmSIpGz0QCKiS87ojiPq3+5/THUeBQMDzHNP3aeu7Jkei/tMR5HQOBoMYMGAATjrpJPnWW2+psa/3Ii8Vpmkqp7uUzQ56/Td99ssvvyyHDBkCwFuynendsAOd6QjDMFRAGQW/6X/726FsSvCM3jKFWqjoxOPxgsfrTQFuVNlGv45gMFiwzUUgEPA8T3qF/zX0XDgcVtU/ioFagXQndL6b+rn6dVNlEwpy7E3ff1vocwloXlfpuvRrp/kRiUTU831BxtK10/jVA1i74/r0tk30uNz0d78s0O8R/Y8qFfnHExEIBFq1pqLjFLpefa4ahuE55qbK984SCoU8c53uQTkEaOpyV68W1Z2EQiF1HoZhqO+VxgPtZf1B7OUAjUn/uPTfR/8c9esjfvTn/AG+9Fh/jd5irpzukz8Y2S8LCv1dCP19+vjoCP19flnt/39fWI+Zwvhlban0x7Zsaf7/AfDoReW0PvvX0UJztSvRq2bq92VT9gRdhS5L9TFE5+Zv7UmvK7SfpHurX297Y0H/LnSdJRgM9hpZpd+zQrKYXkP3RLdBE4XWUv/xE4mEeo6+E7pHuq2vnNZGwn99um1iUwkGg5tsu9Ch9xYa1x0xYMAA9XdP2Fd7ci3X9bnutE3oslt/3BXnQLpnofGlV0LuqX1EW+j7L/qty4ti0Mfzpo6tQgl5xc4P/bPoHnOVaaZPUVlZiccff1xlh+sZ5P5scr/jr7PofaLnzp0rDz/8cJVdS8aIWCxWcMJ2JGQLOVD5p+/96N+3P4CirYWQXkvjSFe4Bg0ahMsuu0yuWrVKVWfwj9VSlmmX0lu9QUqv89RxHPnrX/9a0jn62x4wvRtdQWEHOqOzucou/d3eWAgEAq3aPfhf61fU6fW9RQGm89fvg9+BHQqFlBNEXwcK6RdCeAMMSC+h11KbHN3JXMgoIERhR1upKbRZ0Q1Zxayt/jHYW4xfxaLrDf7nY7FYqw01vba3zIH2aC8YgvSo7tDdCtHdQSZtUeg8KZi30P/pXlZWVra6r6Rr+t9jGEbBwBr6fui3Xq2rO/TAtpx1RDno/oWcS20FR5WatsYG0NqBogd/l5MhPJlMAvAGrpMTxR840dYYKGbP1dY6ousgehB9OeF3KtH4KxSwTw6VQoGIOsXq6G2NFT3Axh9IsjnBckx54p9bJNtK+f22lXjiD54CvGtQOeCfH7rc6ur1py3dutycBLTXa8uxGAqFPI5PkiHF6rmBQMBzDIK+B/1ze5v9ivYAm0p7cjscDrfS7fR7VFlZqf4udP/LSX+g9dswDCQSiVbBAx3pb6R/0OuJYveZuo3CHyTS0ecXsn/QOWyqk3JzaCtgWQ/I6cof/z3W9dNi9ZNSoAegljIAKhKJIBKJFDxWMBj0fP+GYWDgwIGd/syuhGQz0BKY6l+P9H070Hp+FVq32oI+S0+iobFRrH2AzlWnnNbGnoSt9H2ASCSCeDyOV155RU6ZMgW5XA7RaBSO43gErOM4HiXb///NJZ/Pewwen376KWbNmoVZs2bh//7v/0Q2mwXQYrTK5XIAvMZsKSVc14WULdWthRCex0zfh8aD4zit/qePXRov9Hx1dTV23313edJJJ+Hggw/GkCFDIKVsc6ybplmyCGP9c/TPMk0Ta9euxcUXX4xnnnlGRKNR5PN5AM2Om1wup66B6b2QnAoEAvjb3/4mTz75ZACtx0VbnHfeebjrrrsEHUcf40zfoZDS6bquUmhN0wTQrKxKKeE4Dqqrq1FdXY3hw4fLwYMHIxqNwrIspNNpZLNZ1NbWYv369SKVSsE0TXWMYDCoZCgp7VJKWJbl2dwVkrPljK4ThMNhmKYJIQQGDRqE0aNHy6222gpjx47FyJEjkUgkIISAbdvIZrOor6/H2rVr8fXXX+OLL77AqlWrRDabhWVZiMViME0TjuMo2ezXP2hDQTLbMAzYtt3l1xwMBj3rHX23gUCgqPVDHwvkGLAsCwD6xPpD40AnFAqpayToe9XvR29HHwOGYahxEQgEWl1/V+C/lxQ0Szp/T6PP4UAgACllwTkdj8eRSqXUXANa5kZNTQ2GDh0qBwwYgGQyqYJspJRIp9NoaGjAmjVrxLp165DL5dT9d10Xruuqe0TyoifWdzKYOI6DeDwO27bhOE6PzwNy+up7xO6USWTEovvguq5nzIRCIbUv9Z9XIRnT3dA5kAwkR0s6nVb3kgzR+XweQghUVlZi/PjxcocddkBVVRWqq6sxZMgQVFRUQEqJxsZGrF27FnV1ddi4cSP++9//4osvvhBNTU0AmuUt6RJELBZT3yGdS3etj+2hf0d0P2KxGGzbLvq7o/f5ZV2xYzUSicCyLLiui0gkgnw+r97rP4b+WqZvQOsy2R9KOScK2cj0/QPhlxOAd86WA5WVlWhsbATQEuzTXfLVbyctB9lOkMwgDMNQ+0ayvdJ3TTou0CKHq6urseWWW8ohQ4agsrJSjUfLsmBZFjZu3IiVK1eKdevWeWxq9JvGq35PYrEYcrlcr7NRkM2Z5gfJX8MwMHToUIwdO1Zus802GD58OCoqKjBo0CC1P89kMli3bh2++uorLF26FGvWrBErVqxANptV96aiogK0TgLN34Ft25BSesZzucr5QvvrjvDvQTZVxyW7Ls073RZSDPF4HI7jIJ/P99h9DYfDcF3XI9u7S/+hfQ3QPK50/0pXz89Ca01X6PD+6hCO46h729Z3Xg7rG90L/3fht+l0BAXc0Xe7KejrR7FzWicWiyGfzys5CZRWh+nNsAO9l0PKE0WaLFiwQO68885Ip9NIJBKtHDI0ifXoks5g27YnOiWTyagIPdu20djYiL/97W+4//778d///lfQ+bQn2PXz6s4oKqb7oc2AXyDrzgpaNP0LNQAcf/zx8vvf/z4OPfTQVsEgpmmq95NiRu8vZRZeJpNBPB5HPp/3ZKksXboUe++9t1izZo16bbkpzEznYQc60x7kvC6kdPod3VJKVFdX47TTTpPnnHMOxo0bBwDq/bqBQ89EXrduHZ555hncc889WLx4sQDgcZpalqU+qxw2FpuC7gDwbySOPfZYefnll2OXXXZBNptVEclkIPdHqBOmaSKbzeLZZ5/Fr3/9a7F69WoALUYi3RClbwjb+y67CloLddngui7GjBmD8ePHtyskyGhPa9/bb78tamtru+W8u4PBgwdj6tSpUndW0lqfSqWQSCRUYEQ4HIZlWVi4cKFYt26dx9jQ29l1111lPp9XewEykna1/kz6P23SSQf65ptvRFNTk8fw29OQ/POvr3TuVGmCgoxOPvlkeeaZZ2L06NEYMWKEkqNSSjXG6J7H43G4ros5c+bg7rvvxssvvyyamprUPogcdyR3Kysr0dTU1G1rvN+YF4lEsN9++8me3l/R9ZPMJWNNY2Mj5s6d2y0nd8ghh8gRI0YgGAyq8UzGLQqkisViSoa4rot77723LDamhYJCgJaMIF1nOOCAA+Sll16Kgw46CADQ2Nioyp7qaxrNAyklmpqaUFlZiVwuhyeffBI33ngj/u///k9Q4EMgEEA2m21lJCwH5zlBTpOqqiqMGjVKkl4UDoeVPNB/XNdFPp9HLpcTX375pSf4RHfsbYqheMKECZKyQimogdYskiUkW+iYX3zxhehNehrTGjJYDxkyBBMnTpQAVDBVMplEOp3u1PFt21YBa6tWrRLffvutMpDTuKVgfpqTm2NE7ypisRi23npr6bou4vG4kh+k63b1+kTzmuRfMBiE67r47LPPRLncI3/gri5n/f8jtt9+ezljxgz87Gc/QyKRQDwe9zi7bNtW10uyfN26dXjqqadw1113YfHixYJkle6gjMfjyGQyvdJG4Q+KICfWaaedJs8991zsuOOOSj6TPZ2uz3EcZUvU7d1r167Fs88+i6uuukrU1dXBtm2PU96vcwkhymrPQbrvPvvsI7fbbjulS5A+3JGddOnSpZgzZ47QA8PI2VlMAAqNJz3I9KSTTpIU0NrW/p3I5/OIRqPYuHEj/vnPfwq634Uc2l1BJBLBwIEDMXjwYGmaJqLRqLJpW5bVbVVkaE5TcONnn30mujPAheYSVQHcddddJdmcOntcsl2QnM7lclizZo349ttv1fpH+07TNMvSvhUKhZRsiEQiOPnkk6VpmohEIp41D/BWIg2Hw0q/DofD+Mc//iHq6uoANFdYKFZ/IFmkV1M86aSTZEdJhKZpIh6Po76+HpFIBK7r4uWXXxbr1q0rqyAzhtls9N58kyZNkp9++qkqH2yapnQcx9OP2XXdkpewLoTruqoPu23b8rPPPpPPPPOM/P3vfy9POeUUOX36dDlo0CBUVFR4yg9tah8VpvdDFQza6m8yevRo7LXXXvKss86Sd999t3z//fflhg0b1PiSUspMJiPT6bS0LKvNMam3MyjFHPD3VKffN998sxwwYICndUEgEFCPN6fHD1OekOzlEu5MIfQeorQBp3WO1r2tttoKl156qfzwww+V/DJNU+ZyuTZbsBD62p7P5+UXX3wh77zzTnnQQQdJMqIV6qVXDj3+OkIvc6rrOHfffbf85ptvpJTN7TP01hmF5Lrrup7XEdT25u2335aXXHKJ3GqrrTyfHwwGEQ6HPetSoVKZ3U0sFsPJJ5/coWzRZVAqlZIHH3yw7Mo+Zd3Nj3/8Y1lfXy+lbF576XvO5XLq+9a/80wmI4877rjeY/XrgEAggN133102NDSo79p1XXX93YFpmp45l8lk5AUXXFA299gv/4CWiH6a17FYDFVVVfje974nH3nkEdnU1CQzmYxHtkrZ0qrHcRyP7knXTa9fu3atfOmll+Rpp50mq6qq1FzryX1NNBpVeueuu+4qGxsbu35wbAK5XE7d03fffVd2R6nYeDyOOXPmqHPQZYgfkiOZTEaWi/6uy3Bykuhss802uPbaa+Vnn33mWSNJVvjHtw79z38vlixZIi+77DJZU1MDwFuuVC+h2RN9SP3odoWZM2fKpqamVtdYSE/P5XKyoaFB7rnnnhKA0gHa6xvfFgMGDMCbb77ZaiyR3Cx0n1955ZWykZ9M5wiFQvjZz37Wah6Zpqnm4ub++Mfyhg0b5L///W957rnnym233dYzTnV9vxzmJvH888975oVt292mvxTaX61atUrusssushxaHen9tP3fmd+2NHHiRPmrX/1KLliwQGaz2VbXSjKnkMx3XVem02n1eMmSJfL222+X06ZNU3KIWtSUgy6zKejli2k+TJ06Vd5///1yxYoVnnGm35v29t2O46iWkHTf3nzzTXn66afLaDSq1olCbcXKqXw7QXvJQuOmPebOnSsNw/CU9d/ccRGNRjFz5sx2dZJC5HI5+c9//lPSXr0z57CpCCFw+eWXe/YC3bn3yufzntakUkrZ0NAgDz74YNldLeb892P77beXDQ0NUkpZsvVNb49Kx924caN888035bXXXitHjRrlaU1CumlPQ0GTRCAQwODBg/H444+3+i4LXb9/j/nGG29I3V/WEfQ6v83noosuUnaTjtD3iW+++aZMJBJlpT/0JL3fgsZ4Ms0WL14sdtllF7z77rty7NixaqBTBI/ubC8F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KaXrupJh+gOO43h+p1Ip+be//U1uu+22AFAwQpmeB7zZoDTnmP6B3qfp0UcfVWOqWPl57rnnSv04nMnSe9AjW4EWeZBIJLDrrrvKTCajZIqUUqbTaSmllLZte57XcV1X2rYtLcuS1157rdx///2lHtxGnzNgwABMmDBB/uY3v5FffvmlR5YVGnvpdFo++OCDctCgQZ5Nqi63KGOtO8efYRiYNm2auh+2bcumpqaC88iyLGmaZqtrW7hwoTz22GMlbRLIMeTXfYLBIKZOnSoffvjhouamfg6WZanzW7BggayoqOiW++P/Luj7+vGPf1zUuevj7IADDpB9SbaceOKJnjHi/+2/B7Zty8MPP1z2pepKO+64o3Rd13PN/vtAY5eYMWOGpIzTzvwkk0lPD/RgMOjpv9zTBINBrFu3rlN7mqeffloeeuihcuDAga32UBUVFdhyyy1x6qmnyvnz56v3+O83fb5lWfL999+Xu+22m7Js6ffJn+1aCvwBW/QZEyZMkGPHjkV7P2PGjMGECRPkVltthZ122knee++9BeVvWziOI4899lg5cuRIjB8/HuPHj8f2228vhw8fjm222QbbbLMNRowYge22206OHz8eEyZMUP/rLt57771W+n+hsaLPqe46N12/oKylMWPGIJPJqDFWSI9wHEd9T6RPEB9//LE855xzpN7DVV8T9L8nTZok77nnHpnNZluN60wmI3O5nOfeOI6jXuO6rszlcvKdd96RNTU1apz3VOWWgw8+2HO/ipEF/nkspZT5fF5KKeXatWvltttui8rKSvUZ/j0g3csFCxZ4vhv/5/vl9bx588rb8s0UjRACF1xwgWeOEPq6QGPrD3/4gxw5ciSGDh2KkSNHtvszffp0edddd8n6+vpWY8k/Vwmas2eddVaPjzEhBF599dU254N+X+j5+fPny0Qi4ckU3tyfRCKh+jBTpnZ36fXFcNZZZ3nGSz6f3yQdZu3atfL666+XEydOlJFIxNNeTAiBQYMGYfz48bj++uvVnquQzNPH7fXXXy/JYafrQ3qgMR2/uwgEAthxxx1lKpVS50rrnq4b6+uTZVmee/nee+/JmTNnqsxwfW+s75fD4TD23HNP+fLLLxf1HehzT+e+++7r8fmnX59eRW/MmDFoaxzo6HtiKaVsaGiQw4YNK/q7v/HGG9vc69u2rea9/j/LsuQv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Ynx8vNqHOs2o7PSsJmbv1Ol0YmRkJM4777zi/PPPj+OPP7584QtfGIceemj8z//5P+OnfuqnqoZkShMpvFn5k5VD9Xo97r333rj99tvj61//elxxxRVx0003FXn6yRshnU5n1exhmc4hDwmYVl/ccsstcf7558fTnva08ud//ufjqU99ahx00EGx3377xfj4eAwNDVWrA1qtVkxPT8eGDRvijjvuiBtvvDFuv/32uOyyy4oHH3yweo+0Uij933KtlNuRco6VIs1mM2699da49NJL99RhRcTWY6vVanHHHXfE8PBwTE1NLesef1NTU/HZz362WrWQ77dbLtMKj1qtFlu2bIkHHngg+vv7u/aPXQ6bNm0qLrnkknL9+vVdYcE7P9mPdynV6/Wo1WoxNDRU5bPZ2dm46aabqmfZSjYwMBCNRiPWr18fN910U3H00UfHE5/4xPKVr3xlPOtZz4onPvGJMTo6GmvWrKn2aMzl+6s/+OCDcccdd8R//Md/xBVXXBHXXntt0Wg0uqICpPsTEauiDM7zca1Wi29+85tx4YUXxpo1axa0impmZiY2bNhQpPpNCtkZsTKiFIyOjsa//du/xV133RURW+/J+Ph4TE1NVROV0iq0tDKxXq+vmBUceUSSdIyp7EvH+cADD8S5555bXHzxxXHEEUeUz372s+MZz3hGHHjggbHffvtV6XtkZCTKsoypqamYmJiI6enpuOeee+LGG2+Mr33ta/Gf//mfxZ133hkRq6vzbWBgIGq1WkxNTcVll10Wg4ODMTQ0tN1KxaTMVsht3LixKH+ygvih1gWmp6fj5ptvLt72treVL3rRi6LValWhtSOiikhRr9erELbXX3999Pf3L3n9I9Ul77vvvrjggguqek86rlR+5ceR52F2rtPpxLe//e246KKLukLMpkG92dnZrpWuN99884Lve4p6k6IhtNvt+Nmf/dniIx/5SLmQQbzOT7aYajQaccwxx5RXXnllUavVYmZmptpHfSnVarX4yle+Uq1ATSunUz1iqbcKSHk71R8jIjZs2BB33XXXqkjjZVnGyMhIbNy4Mf7iL/6iuOSSS+KZz3xm+fM///PxMz/zM/H4xz8+hoeHq7ZQrvOTiCOpnLnvvvvi+uuvj2uuuSauvvrquPnmm7sSUG++z6/ZSpWeh2kV6+DgYNWOfuCBB+I973lP8eEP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AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAW4v8DGnunZWlViCMAAAAASUVORK5CYII=";
const FIRMA_B64 = null;

function obtenerFechaVenc(inputId) {
    const id = inputId || "fechaVencInput";
    const input = document.getElementById(id);
    if (input && input.value) {
        const d = new Date(input.value + "T12:00:00");
        return d.toLocaleDateString("es-AR", { day: "2-digit", month: "long", year: "numeric" });
    }
    // Default 48hs
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toLocaleDateString("es-AR", { day: "2-digit", month: "long", year: "numeric" });
}

function encabezadoPDF(doc, titulo) {
    const W = 210, M = 20;
    // Fondo rojo header
    doc.setFillColor(220, 38, 38);
    doc.rect(0, 0, W, 36, "F");
    // Logo
    try { doc.addImage(LOGO_B64, "PNG", M, 4, 52, 28, "logo-core", "FAST"); } catch(e) {}
    // Titulo derecha
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.text(titulo.toUpperCase(), W - M, 14, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(255, 220, 220);
    const hoy = new Date();
    const fechaStr = hoy.toLocaleDateString("es-AR", { day: "2-digit", month: "long", year: "numeric" });
    doc.text("Buenos Aires, " + fechaStr, W - M, 22, { align: "right" });
    return hoy;
}

function piePDF(doc, nroAcuerdo) {
    const W = 210, M = 20;
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 282, W, 15, "F");
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(7);
    doc.text("CO-RE | Collection. Recovery | " + nroAcuerdo + " | Documento generado digitalmente", W / 2, 289, { align: "center" });
}

/** Texto de productos para el PDF. La tarjeta de Ualá es siempre Mastercard. */
function textoProductosPDF(tipo, productos) {
    if (tipo === "tarjeta") return "1 Tarjeta de Crédito Mastercard";
    return PropuestaCore.formatearProductos(productos || {});
}

/** `productos` es el texto ya formateado, opcional. Si viene, el recuadro crece 6 mm. */
function bloqueCliente(doc, nombre, dni, y, productos) {
    const W = 210, M = 20;
    const alto = productos ? 32 : 26;
    doc.setFillColor(30, 41, 59);
    doc.roundedRect(M, y, W - M * 2, alto, 3, 3, "F");
    doc.setTextColor(220, 38, 38);
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text("DATOS DEL TITULAR", M + 6, y + 8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(180, 195, 210);
    doc.setFontSize(9.5);
    doc.text("Apellido y Nombre:", M + 6, y + 17);
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.text(nombre.toUpperCase(), M + 52, y + 17);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(180, 195, 210);
    doc.text("DNI:", M + 6, y + 23);
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.text(dni, M + 52, y + 23);

    if (productos) {
        doc.setFont("helvetica", "normal");
        doc.setTextColor(180, 195, 210);
        doc.text("Productos:", M + 6, y + 29);
        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.text(productos, M + 52, y + 29);
    }

    return y + alto + 7;   // sin productos da y+33, igual que antes
}

/** Datos bancarios según el tipo de producto y si hay quita: la única fuente es PropuestaCore.datosCuenta. */
function obtenerDatosCuenta(tipo, conQuita) {
    return PropuestaCore.datosCuenta(tipo, conQuita);
}

function bloquePago(doc, y, tipo, conQuita) {
    const W = 210, M = 20;
    const datos = obtenerDatosCuenta(tipo, conQuita);

    doc.setFillColor(10, 30, 50);
    doc.roundedRect(M, y, W - M * 2, 34, 3, 3, "F");
    doc.setDrawColor(220, 38, 38);
    doc.setLineWidth(0.5);
    doc.roundedRect(M, y, W - M * 2, 34, 3, 3, "S");
    doc.setTextColor(220, 38, 38);
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text("DATOS PARA EL PAGO — TRANSFERENCIA BANCARIA OBLIGATORIA", M + 6, y + 8);
    doc.setFont("helvetica", "normal");

    // Si no hay alias (Wilobank), mostramos "Banco" en su lugar
    const items = datos.alias
        ? [
            ["Razón Social:", datos.razonSocial],
            ["CUIT:", datos.cuit],
            ["CBU:", datos.cbu],
            ["Alias:", datos.alias],
        ]
        : [
            ["Razón Social:", datos.razonSocial],
            ["CUIT:", datos.cuit],
            ["CBU:", datos.cbu],
            ["Banco:", datos.banco],
        ];

    items.forEach(([l, v], i) => {
        const ry = y + 16 + i * 5;
        doc.setTextColor(148, 163, 184);
        doc.setFontSize(8.5);
        doc.text(l, M + 6, ry);
        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.text(v, M + 32, ry);
        doc.setFont("helvetica", "normal");
    });
    return y + 41;
}

/**
 * Política de cobro vigente desde el 16/09/2026: Back Office imputa a mano, así que cada
 * documento pide comprobante y DNI del titular de la cuenta de origen, y avisa que no se
 * ingrese dinero en la cuenta Ualá hasta la acreditación.
 *
 * `bloqueTerminos` reserva 9 mm por cláusula: ninguna puede pasar de dos renglones.
 */
const CLAUSULA_NO_INGRESAR = "No ingrese dinero a su cuenta Ualá hasta que el pago esté acreditado";

const CLAUSULAS_CANCELACION = [
    "1. El beneficio queda condicionado al pago total del monto acordado antes del vencimiento establecido. Pasada esa fecha, la oferta caduca automáticamente.",
    "2. El pago debe realizarse exclusivamente al CBU indicado, enviando el comprobante y el DNI del titular de la cuenta de origen. Pagos a CVU u otras cuentas no serán reconocidos.",
    "3. Una vez acreditado el pago cancelatorio, la deuda quedará saldada en su totalidad. La regularización ante el BCRA/VERAZ ocurre al mes siguiente del pago cancelatorio.",
    "4. Este beneficio aplica exclusivamente a la deuda y al producto identificados en este documento. " + CLAUSULA_NO_INGRESAR + " (72 hs hábiles).",
    "5. Ante cualquier consulta, comunicarse exclusivamente por el canal oficial de gestión Tel: 0800-345-9707 .",
    "6. Libre deuda: Una vez que verifique que su saldo esta en 0, solicite el libre deuda por mail a hola@Ualá.com.ar"
];

const CLAUSULA_PAGO_EN_CUOTAS = "1. Los pagos deben realizarse exclusivamente al CBU informado. " + CLAUSULA_NO_INGRESAR + ".";
const CLAUSULA_COMPROBANTE_CUOTAS = "2. Es obligatorio enviar el comprobante y el DNI del titular de la cuenta de origen para imputar cada pago.";

function bloqueTerminos(doc, clausulas, y) {
    const W = 210, M = 20;
    const altura = 14 + clausulas.length * 9;
    doc.setFillColor(30, 41, 59);
    doc.roundedRect(M, y, W - M * 2, altura, 3, 3, "F");
    doc.setTextColor(220, 38, 38);
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text("TÉRMINOS Y CONDICIONES", M + 6, y + 8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(175, 190, 205);
    doc.setFontSize(7.8);
    clausulas.forEach((c, i) => {
        const lines = doc.splitTextToSize(c, W - M * 2 - 12);
        doc.text(lines, M + 6, y + 16 + i * 9);
    });
    return y + altura + 6;
}

/**
 * Bloque de firmas. La usan los tres PDF, así que lo que se toque acá los toca a los tres.
 *
 * El primer texto que se pinta es el nombre, en `lineaY - 12`: con `lineaY = y + 25` el
 * bloque arrastraba 13 mm en los que no dibujaba nada, y en cambio terminaba en `y + 30`.
 * Con el bloque arrancando en 263 —que es donde lo dejan los tres documentos— la línea de
 * firma caía en 288 y "Firma y Sello CO-RE" en 293, los dos adentro de la banda opaca del
 * pie (`piePDF` pinta de 282 a 297 y se dibuja DESPUÉS de este bloque): quedaban tapados.
 *
 * Con `lineaY = y + 12` el contenido pasa a ocupar de `y` a `y + 17` —el mismo alto de
 * antes, sin el aire muerto de arriba—, la aclaración cae en 280 y todo queda arriba de
 * la banda. No hubo que mover ningún otro bloque.
 */
function bloqueFiremas(doc, y) {
    const W = 210, M = 20;
    const lineaY = y + 12;

    doc.setDrawColor(51, 65, 85);
    doc.setLineWidth(0.3);

    // --- FIRMA TITULAR (IZQUIERDA) ---
    

    // --- FIRMA CO-RE (DERECHA) ---
    const inicioDerecha = W - M - 70;

    // 1. Nombre de la Responsable (Un poco más arriba de la línea)
    doc.setTextColor(220, 38, 38);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('María Valeria Fandiño', inicioDerecha, lineaY - 12);

    // 2. Cargo y Empresa
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('Responsable de Gestión', inicioDerecha, lineaY - 7);
    doc.text('CO-RE | Collection. Recovery', inicioDerecha, lineaY - 3);

    // 3. La Línea
    doc.line(inicioDerecha, lineaY, W - M, lineaY);

    // 4. Aclaración debajo de la línea
    doc.setTextColor(148, 163, 184);
    doc.setFontSize(8);
    doc.text("Firma y Sello CO-RE", inicioDerecha, lineaY + 5);
}

/** `datos` es opcional: es una foto del carrito. Sin él lee del DOM, igual que siempre. */
function generarPDFQuita(montoFinal, porcReal, tipoParam, datos, opcion) {
    const nombre = datos ? datos.nombre : (document.getElementById("nombreInput")?.value || "");
    const dni    = datos ? datos.dni    : (document.getElementById("dniInput")?.value || "");

    if (!nombre || !dni) {
        errorEnCampo(!nombre ? campoVisible("nombreInput", "nombreCuotaInput") : campoVisible("dniInput", "dniCuotaInput"),
            "Para generar el PDF completá el nombre y el DNI del titular.");
        return;
    }

    // Prioridad: parámetro directo del botón > selector del DOM > default préstamo
    var tipo;
    if (tipoParam === "tarjeta") {
        tipo = "tarjeta";
    } else if (tipoParam === "prestamo") {
        tipo = "prestamo";
    } else {
        var selQuita = document.getElementById("tipoProductoQuita");
        tipo = (selQuita && selQuita.value === "tarjeta") ? "tarjeta" : "prestamo";
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
    const W = 210, M = 20;

    const tituloDoc = tipo === "tarjeta" ? "Acuerdo Cancelatorio — Tarjeta" : "Acuerdo Cancelatorio";
    const hoy = encabezadoPDF(doc, tituloDoc);
    const nroAcuerdo = "QUI-" + hoy.getFullYear() + "-" + String(Math.floor(Math.random() * 90000) + 10000);

    // Número de acuerdo en rojo suave arriba
    doc.setFontSize(8);
    doc.setTextColor(255, 180, 180);
    doc.text("N° " + nroAcuerdo, W - M, 30, { align: "right" });

    let y = 44;
    const productos = datos ? datos.productos : {
        prestamos: parseInt(document.getElementById("cantPrestamos")?.value, 10) || 0,
        cuotificaciones: parseInt(document.getElementById("cantCuotificaciones")?.value, 10) || 0,
    };
    y = bloqueCliente(doc, nombre, dni, y, textoProductosPDF(tipo, productos));

    // Captura de datos: de `datos` si vino, si no de los inputs
    const totalConInteres = datos
        ? datos.totalConInteres
        : PropuestaCore.parseMonto(document.getElementById("totalConInteresInput")?.value || "0") || 0;
    const diasMora = datos ? datos.diasMora : (parseInt(document.getElementById("moraInput")?.value) || 0);
    const ahorroReal = totalConInteres - montoFinal;
    const fechaVenc = datos ? datos.fechaVenc : obtenerFechaVenc("fechaVencInputQuita");
    const capital = opcion ? opcion.capital : (datos ? datos.capital : 0);
    const interesesCondonados = opcion ? opcion.interesesCondonados : Math.max(0, totalConInteres - capital);
    const descuentoCapital = opcion ? opcion.descuentoCapital : 0;

    // Siete ítems canónicos necesitan 58 mm; seis ítems legados, 52 mm. En ambos casos el
    // último renglón conserva 5 mm de aire y la firma completa queda antes del pie.
    const altoCondiciones = opcion ? 58 : 52;
    doc.setFillColor(30, 41, 59);
    doc.roundedRect(M, y, W - M * 2, altoCondiciones, 3, 3, "F");
    
    doc.setTextColor(220, 38, 38);
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text("CONDICIONES DEL ACUERDO CANCELATORIO", M + 6, y + 8);

    const tipoDesc = tipo === "tarjeta"
        ? "Cancelación de deuda de Tarjeta de Crédito"
        : "Cancelación total con descuento por pago único (Préstamo)";

    const items = opcion ? [
        ["Tipo:", opcion.esPagoTotal ? "Cancelación total sin quita" : "Cancelación con quita"],
        ["Saldo Total Actual:", formatoMonto(totalConInteres)],
        ["Saldo capital:", formatoMonto(capital)],
        ["Intereses condonados:", formatoMonto(interesesCondonados)],
        ["Descuento sobre capital:", opcion.quita + "% (" + formatoMonto(descuentoCapital) + ")"],
        ["Monto final a abonar:", formatoMonto(opcion.montoTotal)],
        ["Vencimiento de la oferta:", fechaVenc],
    ] : [
        ["Tipo:", tipoDesc],
        ["Saldo Total Actual:", "$" + totalConInteres.toLocaleString("es-AR", { minimumFractionDigits: 2 })],
        ["Monto final a abonar:", "$" + PropuestaCore.pesosArriba(montoFinal).toLocaleString("es-AR")],
        ["Descuento aplicado:", porcReal + "% sobre el saldo total"],
        ["Importe descontado:", "$" + ahorroReal.toLocaleString("es-AR", { minimumFractionDigits: 2 })],
        ["Vencimiento de la oferta:", fechaVenc],
    ];

    doc.setFont("helvetica", "normal");
    items.forEach(([label, val], i) => {
        const ry = y + 17 + i * 6;
        
        doc.setTextColor(148, 163, 184);
        doc.setFontSize(8.5);
        doc.text(label, M + 6, ry);

        let color = [248, 250, 252];
        if (label === "Monto final a abonar:") {
            color = [34, 197, 94];
        } else if (label === "Vencimiento de la oferta:") {
            color = [34, 197, 94];
        }

        doc.setTextColor(...color);
        doc.setFont("helvetica", "bold");
        doc.text(val, M + 55, ry);
        doc.setFont("helvetica", "normal");
    });

    y += altoCondiciones + 4;

    // El pago total de tarjeta conserva su CBU normal; cualquier beneficio usa
    // la cuenta específica de TDC con quita. En préstamos ambas ramas coinciden.
    const conQuita = opcion ? PropuestaCore.conQuitaEfectiva(opcion) : true;
    y = bloquePago(doc, y, tipo, conQuita);

    y = bloqueTerminos(doc, CLAUSULAS_CANCELACION, y);
    bloqueFiremas(doc, y);
    piePDF(doc, nroAcuerdo);

    doc.save("Acuerdo_Cancelatorio_" + nombre.replace(/\s+/g, "_") + "_" + nroAcuerdo + ".pdf");
}

/** Acuerdo específico para una oferta canónica de quita en cuotas. */
function generarPDFQuitaEnCuotas(opcion, datos) {
    const nombre = datos ? datos.nombre : "";
    const dni = datos ? datos.dni : "";
    if (!nombre || !dni) {
        errorEnCampo(!nombre ? campoVisible("nombreInput", "nombreCuotaInput") : campoVisible("dniInput", "dniCuotaInput"),
            "Para generar el PDF completá el nombre y el DNI del titular.");
        return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
    const W = 210, M = 20;
    const hoy = encabezadoPDF(doc, "ACUERDO DE QUITA EN CUOTAS");
    const nroAcuerdo = "QCU-" + hoy.getFullYear() + "-" + String(Math.floor(Math.random() * 90000) + 10000);

    doc.setFontSize(8);
    doc.setTextColor(255, 180, 180);
    doc.text("N° " + nroAcuerdo, W - M, 30, { align: "right" });

    let y = 44;
    y = bloqueCliente(doc, nombre, dni, y, textoProductosPDF(datos.tipo, datos.productos));
    const totalConInteres = datos.totalConInteres;
    const descuentoCapital = opcion.descuentoCapital;
    const items = [
        ["Tipo de acuerdo:", "Quita en cuotas"],
        ["Saldo Total Actual:", formatoMonto(totalConInteres)],
        ["Saldo capital:", formatoMonto(opcion.capital)],
        ["Intereses condonados:", formatoMonto(opcion.interesesCondonados)],
        ["Descuento sobre capital:", opcion.quita + "% (" + formatoMonto(descuentoCapital) + ")"],
        ["Cantidad de cuotas:", opcion.cuotas + " cuotas"],
        ["Valor de cuota:", formatoMonto(opcion.valorCuota)],
        ["Vencimiento de la primera cuota:", datos.fechaVenc],
        ["Aplicación de la quita:", "Al abonar la última cuota"]
    ];

    const altoCondiciones = 68;
    doc.setFillColor(30, 41, 59);
    doc.roundedRect(M, y, W - M * 2, altoCondiciones, 3, 3, "F");
    doc.setTextColor(220, 38, 38);
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text("CONDICIONES DEL ACUERDO", M + 6, y + 8);
    doc.setFont("helvetica", "normal");
    items.forEach(([label, valor], indice) => {
        const ry = y + 17 + indice * 6;
        doc.setTextColor(148, 163, 184);
        doc.setFontSize(8.5);
        doc.text(label, M + 6, ry);
        doc.setTextColor(label === "Valor de cuota:" ? 34 : 248,
            label === "Valor de cuota:" ? 197 : 250,
            label === "Valor de cuota:" ? 94 : 252);
        doc.setFont("helvetica", "bold");
        doc.text(valor, M + 60, ry);
        doc.setFont("helvetica", "normal");
    });

    y += altoCondiciones + 4;
    y = bloquePago(doc, y, datos.tipo, true);
    y = bloqueTerminos(doc, [
        CLAUSULA_PAGO_EN_CUOTAS,
        CLAUSULA_COMPROBANTE_CUOTAS,
        "3. La quita se aplica al abonar la última cuota. Si el plan no se completa, el beneficio queda sin efecto y se reclamará el saldo total.",
        "4. La actualización en BCRA depende de los tiempos del organismo (60 días aprox).",
        "5. Libre deuda: Una vez abonada la última cuota, solicite el libre deuda a hola@Ualá.com.ar."
    ], y);
    bloqueFiremas(doc, y);
    piePDF(doc, nroAcuerdo);
    doc.save("Acuerdo_Quita_en_Cuotas_" + nombre.replace(/\s+/g, "_") + "_" + nroAcuerdo + ".pdf");
}

/** Emite el PDF desde la misma foto completa que usan el carrito y el mensaje. */
function generarPDFOpcion(opcionCompleta) {
    if (!opcionCompleta) return;
    if (opcionCompleta.deuda === "tarjeta") {
        const politica = PropuestaCore.validarAgregado([], opcionCompleta);
        if (!politica.ok) {
            avisar("⚠️ " + politica.motivo);
            return;
        }
    }
    switch (opcionCompleta.modalidad) {
        case "pago_unico":
            generarPDFQuita(
                opcionCompleta.montoTotal,
                opcionCompleta.quitaSobreTotal,
                opcionCompleta.deuda,
                opcionCompleta,
                opcionCompleta
            );
            return;
        case "cuotas_sin_quita":
            generarPDFCuotas(opcionCompleta, opcionCompleta);
            return;
        case "quita_en_cuotas":
            generarPDFQuitaEnCuotas(opcionCompleta, opcionCompleta);
            return;
        default:
            avisar("La opción ya no está disponible. Recalculá.");
    }
}

/** 4. CAMPAÑA DE QUITAS **/
function generarEscalaQuitas() {
    recalcularNegociacion();
    mostrarResultados("resultadosQuitas");
}

function contextoQuitasDelCalculo(datos) {
    const input = document.getElementById("fechaVencInputQuita");
    const vencimiento = input && input.value
        ? new Date(input.value + "T12:00:00")
        : new Date();
    if (!(input && input.value)) vencimiento.setDate(vencimiento.getDate() + 2);
    return Object.freeze({
        capital: datos.capital,
        totalConInteres: datos.totalConInteres,
        diasMora: datos.diasMora,
        fechaInicioMoraISO: datos.fechaInicioMoraISO,
        tipo: datos.tipo,
        nombre: datos.nombre,
        dni: datos.dni,
        productos: datos.productos,
        fechaVenc: vencimiento.toLocaleDateString("es-AR", { day: "2-digit", month: "long", year: "numeric" }),
        fechaVencISO: input && input.value ? input.value : isoFechaLocal(vencimiento),
        diaVenc: vencimiento.getDate()
    });
}

function formatoMonto(monto) {
    return "$" + monto.toLocaleString("es-AR");
}

function textoSemaforo(opcion) {
    return opcion.prioridad.charAt(0).toUpperCase() + opcion.prioridad.slice(1);
}

const CAMINOS_COMERCIALES = [
    { modalidad: "pago_unico", titulo: "Cancelación en un pago" },
    { modalidad: "cuotas_sin_quita", titulo: "Cuotas sin quita" },
    { modalidad: "quita_en_cuotas", titulo: "Quita en cuotas" }
];

function modelosResumenComercial(resultados) {
    const modelos = CAMINOS_COMERCIALES.map(({ modalidad, titulo }) => {
        const resultado = resultados && resultados[modalidad === "pago_unico" ? "pagoUnico" : modalidad === "cuotas_sin_quita" ? "cuotas" : "quitaEnCuotas"];
        return {
            modalidad,
            titulo,
            resultado,
            opcion: resultado ? PropuestaCore.mejorPorModalidad(resultado.opciones, modalidad) : null
        };
    });
    const disponibles = modelos.filter((modelo) => modelo.opcion)
        .slice()
        .sort((a, b) => PropuestaCore.ordenarComercial(a.opcion, b.opcion));
    const noDisponibles = modelos.filter((modelo) => !modelo.opcion);
    return disponibles.concat(noDisponibles);
}

function renderResumenes(resultados) {
    document.querySelectorAll("[data-resumen-caminos]").forEach((contenedor) => {
        contenedor.innerHTML = "";
        modelosResumenComercial(resultados).forEach(({ modalidad, titulo, resultado, opcion }) => {
            const tarjeta = document.createElement("button");
            tarjeta.type = "button";
            tarjeta.className = `tarjeta-camino ${opcion ? `prioridad-${opcion.prioridad}` : "tarjeta-camino-inactiva"}`;
            tarjeta.dataset.modalidad = modalidad;

            if (!opcion) {
                tarjeta.disabled = true;
                tarjeta.innerHTML = `<strong>${titulo}</strong><span class="etiqueta-prioridad">No disponible</span><span>${resultado ? resultado.motivo : "Calculá las opciones para ver este camino."}</span>`;
            } else {
                tarjeta.innerHTML = `<strong>${titulo}</strong><span class="etiqueta-prioridad">Prioridad ${textoSemaforo(opcion)}</span>` +
                    `<span>${opcion.motivoPrioridad}</span>` +
                    `<span>Cobro inicial: ${formatoMonto(opcion.cobroInicial)}</span>` +
                    `<span>Total recuperado: ${formatoMonto(opcion.montoTotal)}</span>` +
                    `<span>${opcion.cuotas === 1 ? "1 pago" : `${opcion.cuotas} pagos`}</span>`;
                tarjeta.addEventListener("click", () => navegarAModalidad(modalidad));
            }
            contenedor.appendChild(tarjeta);
        });
    });
}

function detalleQuita(opcion) {
    if (opcion.esPagoTotal) {
        return `<strong>Cancelación total sin quita</strong><br>` +
            `<small>Sin condonación de intereses ni descuento de capital.</small>`;
    }
    const etiqueta = opcion.quita === 0
        ? "Quita sólo de intereses"
        : `100% de intereses + ${opcion.quita}% sobre capital`;
    return `<strong>${etiqueta}</strong><br>` +
        `<small>Intereses condonados: ${formatoMonto(opcion.interesesCondonados)}<br>` +
        `Descuento de capital: ${opcion.quita}% (${formatoMonto(opcion.descuentoCapital)})</small>`;
}

function botonesOfertaQuita(id) {
    return `<button class="copiar-btn" onclick="copiarChatQuita('${id}', this)">Copiar</button> ` +
        `<button class="copiar-btn" onclick="generarPDFQuitaDesdeOferta('${id}')">PDF</button> ` +
        `<button class="copiar-btn btn-agregar" onclick="agregarOfertaQuita('${id}')">Sumar</button>`;
}

function renderPagoUnico(opciones) {
    const cuerpo = document.querySelector("#tablaPagoUnico tbody");
    if (!cuerpo) return;
    cuerpo.innerHTML = "";
    opciones.forEach((opcion) => {
        const fila = document.createElement("tr");
        fila.innerHTML = `<td><strong class="prioridad-${opcion.prioridad}" title="${opcion.motivoPrioridad}">${textoSemaforo(opcion)}</strong><br><small>${opcion.motivoPrioridad}</small></td>` +
            `<td>${detalleQuita(opcion)}</td>` +
            `<td><strong>${formatoMonto(opcion.montoTotal)}</strong><br><small>Total efectivo</small></td>` +
            `<td>${botonesOfertaQuita(opcion.id)}</td>`;
        cuerpo.appendChild(fila);
    });
}

function renderQuitaEnCuotas(opciones) {
    const cuerpo = document.querySelector("#tablaQuitaEnCuotas tbody");
    if (!cuerpo) return;
    cuerpo.innerHTML = "";
    opciones.forEach((opcion) => {
        const fila = document.createElement("tr");
        fila.innerHTML = `<td><strong class="prioridad-${opcion.prioridad}" title="${opcion.motivoPrioridad}">${textoSemaforo(opcion)}</strong><br><small>${opcion.motivoPrioridad}</small></td>` +
            `<td><strong>${opcion.cuotas} cuotas</strong><br>${detalleQuita(opcion)}</td>` +
            `<td>${opcion.cuotas} × <strong>${formatoMonto(opcion.valorCuota)}</strong></td>` +
            `<td><strong>${formatoMonto(opcion.montoTotal)}</strong></td>` +
            `<td>${botonesOfertaQuita(opcion.id)}</td>`;
        cuerpo.appendChild(fila);
    });
}

function ofertaQuitaActual(id) {
    if (!vencimientoNegociacionValido()) return null;
    const opcion = estadoOfertas.pagoUnico.get(id) || estadoOfertas.quitaEnCuotas.get(id);
    const contexto = contextoQuitas.get(id);
    if (opcion && contexto) return { opcion, contexto };
    mostrarEstadoOfertas("estadoPagoUnico", false, "Recalculá las opciones con los datos actuales.");
    mostrarEstadoOfertas("estadoQuitaEnCuotas", false, "Recalculá las opciones con los datos actuales.");
    return null;
}

function copiarChatQuita(id, btn) {
    const oferta = ofertaQuitaActual(id);
    if (!oferta) return;
    const { opcion, contexto } = oferta;
    const foto = opcionCompleta(opcion, contexto);
    if (!foto.fechaInicioMoraISO) {
        errorEnCampo(campoVisible("fechaInicioMoraInputCuotas", "fechaInicioMoraInput"), "Completá la fecha de inicio de mora de Emerix y recalculá las opciones antes de copiar el mensaje.");
        return;
    }
    const mensaje = PropuestaCore.armarMensaje([foto], { nombre: foto.nombre, dni: foto.dni }, { operador: nombreOperador() });
    copiarTexto(mensaje, btn).then((copiado) => {
        if (copiado && window.CasosRecientes) CasosRecientes.registrarEnvio([foto]);
    });
}

function generarPDFQuitaDesdeOferta(id) {
    const oferta = ofertaQuitaActual(id);
    if (!oferta) return;
    const { opcion, contexto } = oferta;
    generarPDFOpcion(opcionCompleta(opcion, contexto));
}

function agregarOfertaQuita(id) {
    const oferta = ofertaQuitaActual(id);
    if (!oferta) return;
    const { opcion, contexto } = oferta;
    Propuestas.agregarOpcion(opcionCompleta(opcion, contexto));
}

function vencimientoNegociacionValido() {
    const venc = PropuestaCore.validarFechaVenc(document.getElementById("fechaVencInputQuita").value, new Date());
    if (!venc.ok) {
        ["estadoCuotas", "estadoPagoUnico", "estadoQuitaEnCuotas"].forEach((id) => mostrarEstadoOfertas(id, false, venc.motivo));
    }
    return venc.ok;
}

/** 5. DATOS DE PAGO **/
/** Líneas [etiqueta, valor] de la cuenta elegida en "Información de Pago", salidas de PropuestaCore.datosCuenta. */
function lineasCaja() {
    const tipo = document.getElementById("cajaTipo").value;
    const conQuita = tipo === "tarjeta" && document.getElementById("cajaQuita").value === "con";
    const d = PropuestaCore.datosCuenta(tipo, conQuita);
    const lineas = [["Razón Social", d.razonSocial], ["CUIT", d.cuit], ["CBU", d.cbu]];
    if (d.alias) lineas.push(["Alias", d.alias]);
    lineas.push(["Banco", d.banco]);
    return lineas;
}

function renderCaja() {
    const cont = document.getElementById("datosTransferenciaCompleto");
    if (!cont) return;
    // Con préstamo la cuenta es la misma con o sin quita: el selector solo aplica a tarjeta.
    document.getElementById("cajaQuitaGrupo").hidden = document.getElementById("cajaTipo").value !== "tarjeta";
    cont.innerHTML = lineasCaja().map(([k, v]) => `<p><strong>${k}:</strong> ${v}</p>`).join("");
}

function copiarTodoPago(btn) {
    const info = lineasCaja().map(([k, v]) => `${k.toUpperCase()}: ${v}`).join("\n");
    copiarTexto(info, btn);
}

/** Recibe una opción canónica y su contexto congelado desde Cuotas. */
function generarPDFCuotas(opcionOcuotas, contextoOValor, datosLegado) {
    const opcion = typeof opcionOcuotas === "object" ? opcionOcuotas : null;
    const numCuotas = opcion ? opcion.cuotas : opcionOcuotas;
    const valorCuota = opcion ? opcion.valorCuota : contextoOValor;
    const datos = opcion ? contextoOValor : datosLegado;
    const nombre = datos ? datos.nombre : (document.getElementById("nombreCuotaInput")?.value || "CLIENTE");
    const dni    = datos ? datos.dni    : (document.getElementById("dniCuotaInput")?.value || "---");
    const saldoTotal = datos
        ? (datos.saldoTotal ?? (opcion && opcion.saldoTotal))
        : (PropuestaCore.parseMonto(document.getElementById("saldoInput").value || "0") || 0);

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
    const W = 210, M = 20;
    
    // Encabezado
    encabezadoPDF(
        doc,
        opcion && opcion.modalidad === "cuotas_sin_quita"
            ? "ACUERDO DE PAGO EN CUOTAS SIN QUITA"
            : "ACUERDO DE REFINANCIACIÓN EN CUOTAS"
    );
    const nroAcuerdo = "ACU-" + new Date().getFullYear() + "-" + Math.floor(Math.random()*90000+10000);

    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text("N° " + nroAcuerdo, 190, 30, { align: "right" });

    // La foto canónica fija el total efectivo; la firma numérica existente conserva el cálculo
    // para documentos ajenos a estas ofertas. Así cada documento muestra cifras que cierran.
    const totalAAbonar = opcion ? opcion.montoTotal : numCuotas * valorCuota;
    // Porcentaje sobre el SALDO TOTAL, el único que ve el deudor (el de capital es interno).
    // Se calcula contra `totalAAbonar` —la misma suma de cuotas que figura en el recuadro—
    // para que las tres cifras cierren entre sí.
    const porcQuita = saldoTotal > 0
        ? Math.floor(((saldoTotal - totalAAbonar) / saldoTotal) * 100)
        : 0;
    // Se decide por el PORCENTAJE ya redondeado, no por la diferencia de montos: es el mismo
    // criterio que usa `copiarPlan` para el WhatsApp (`quitaSobreTotal > 0`). Si el redondeo
    // de `valorCuota` deja una diferencia tan chica que el `Math.floor` da 0, informar por la
    // diferencia haría que este acuerdo —que se firma— dijera "Quita aplicada: 0% sobre el
    // saldo total" mientras el mensaje del mismo plan no menciona ninguna quita. Las dos
    // piezas tienen que decir lo mismo. Se resuelve acá, antes de la geometría, porque este
    // mismo booleano gobierna el alto del recuadro y las compensaciones de milímetros: si el
    // alto y los ítems se decidieran por criterios distintos, el recuadro no cerraría.
    // El criterio es SOLO el porcentaje, sin exigir `datos`: `generarPDFPlanElegido` emite el
    // PDF de un plan de la grilla sin foto del carrito, y con el `!!datos` ese documento
    // apagaba el bloque de quita entero. Salía con "Saldo Total: $1.500.000" contra 3 cuotas
    // de $350.000 y sin mencionar ninguna quita, mientras el botón Copiar de al lado decía
    // "Quita aplicada: 30% sobre el saldo total": el acuerdo firmado no registraba el
    // beneficio y sus propias cifras no cerraban. Sin `datos`, `saldoTotal` sale de
    // `saldoInput` —espejado con `totalConInteresInput`—, así que `porcQuita` se calcula bien.
    const hayQuita = opcion ? opcion.modalidad === "quita_en_cuotas" : porcQuita > 0;

    // Geometría: con quita el recuadro de condiciones lleva 2 ítems más (12 mm) y hay que
    // devolverlos para que el bloque de firmas no se caiga de la hoja. Se sacan de fondo
    // vacío, sin mover ningún texto respecto del borde de su propio recuadro:
    //   5 mm  el aire entre la banda del encabezado (termina en 36) y el primer recuadro
    //   2 mm  el aire abajo del último ítem de condiciones (5 → 3, el mismo que usa el
    //         bloque de pago)
    //   3 mm  la separación entre el recuadro de pago y el de términos (7 → 4)
    //   2 mm  la separación entre términos y firmas (6 → 4)
    // Sin quita no se recorta nada: el documento queda milímetro por milímetro como hoy.
    let y = hayQuita ? 39 : 44;
    const productos = datos ? datos.productos : {
        prestamos: parseInt(document.getElementById("cantPrestamos")?.value, 10) || 0,
        cuotificaciones: parseInt(document.getElementById("cantCuotificaciones")?.value, 10) || 0,
    };
    // Este plan nunca incluye tarjeta, así que el texto sale siempre por la rama préstamo.
    const txtProductos = textoProductosPDF("prestamo", productos);

    // Bloque Datos del Titular. Encabezado celeste propio de este PDF: no se unifica
    // con bloqueCliente (rojo) porque este acuerdo ya circula con este aspecto.
    // Con la línea de productos el recuadro pasa de 28 a 35 (el texto apoya en y+31).
    doc.setFillColor(30, 41, 59);
    doc.roundedRect(M, y, W - M * 2, txtProductos ? 35 : 28, 3, 3, "F");
    doc.setTextColor(56, 189, 248);
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.text("DATOS DEL TITULAR", M + 6, y + 8);
    doc.setTextColor(255, 255, 255);
    doc.text(`Nombre: ${nombre.toUpperCase()}`, M + 6, y + 17);
    doc.text(`DNI: ${dni}`, M + 6, y + 24);
    if (txtProductos) {
        doc.text(`Productos: ${txtProductos}`, M + 6, y + 31);
    }

    y += txtProductos ? 39 : 32;   // recuadro + 4 de separación
    // Bloque Condiciones.
    // Alto 52: con el interlineado de 6 mm el último ítem apoya en y+47 y quedan 5 mm de aire.
    // Antes eran 60 con paso de 7 mm; entre esto y las separaciones se recuperan los 16 mm
    // que suman la línea de productos (7) y la cláusula 7 (9), para que el bloque de firmas
    // quede en la misma y de siempre y no se caiga de la hoja.
    // Con quita son 8 ítems: el último apoya en y+59 y el recuadro cierra en y+62, dejando
    // 3 mm de aire (el mismo que ya tiene el bloque de pago).
    const altoCondiciones = hayQuita ? 62 : 52;
    doc.setFillColor(30, 41, 59);
    doc.roundedRect(M, y, W - M * 2, altoCondiciones, 3, 3, "F");
    doc.setTextColor(56, 189, 248);
    doc.text("CONDICIONES DEL ACUERDO", M + 6, y + 8);
    
    const fechaVenc = datos ? datos.fechaVenc : obtenerFechaVenc("fechaVencInput");

    // El día del mes de "Cuotas siguientes" NO se puede sacar de `fechaVenc`: llega ya
    // formateado como texto ("20 de agosto de 2026"). Con `datos` viene aparte en `diaVenc`
    // —el carrito lo saca de su fecha ISO—; leerlo del input acá mostraría el día que quedó
    // en pantalla, que puede ser otro que el congelado en la propuesta. Sin `datos`, del DOM.
    let diaVenc;
    if (datos) {
        diaVenc = datos.diaVenc || "--";
    } else {
        const inputFecha = document.getElementById("fechaVencInput").value;
        diaVenc = inputFecha ? new Date(inputFecha + "T12:00:00").getDate() : "--";
    }

    // La quita y el total a abonar van pegados al saldo, que es contra lo que se comparan.
    // Sin quita el recuadro queda con los 6 ítems de siempre.
    const items = [
        ["Tipo de acuerdo:", "Plan de pagos sin interés en cuotas fijas"],
        ["Saldo Total:", `$${saldoTotal.toLocaleString("es-AR")}`],
    ];
    if (hayQuita) {
        items.push(["Quita aplicada:", `${porcQuita}% sobre el saldo total`]);
        items.push(["Total a abonar:", `$${totalAAbonar.toLocaleString("es-AR")}`]);
    }
    items.push(
        ["Cantidad de cuotas:", `${numCuotas} cuotas`],
        ["Valor de cuota:", `$${valorCuota.toLocaleString("es-AR")}`],
        ["Vencimiento de cuota:", fechaVenc],
        ["Cuotas siguientes:", PropuestaCore.textoDiaVenc(diaVenc).replace(/^e/, "E")]
    );

    items.forEach(([label, val], i) => {
        const ry = y + 17 + i * 6;   // paso de 6 mm, el mismo que usa el PDF de quita

        // 1. Dibujamos la etiqueta siempre en gris
        doc.setTextColor(148, 163, 184);
        doc.setFont("helvetica", "normal");
        doc.text(label, M + 6, ry);

        // 2. Lógica de colores para el VALOR (val)
        let color = [255, 255, 255]; // Blanco por defecto
        
        // IMPORTANTE: El texto debe coincidir EXACTO con el array de arriba
        if (label === "Valor de cuota:") {
            color = [34, 197, 94]; // VERDE
        } else if (label === "Vencimiento de cuota:") {
            color = [34, 197, 94]; // VERDE
        } else if (label === "Cuotas siguientes:") {
            color = [245, 158, 11]; // NARANJA/AMARILLO
        
        }else if(label === "Cantidad de cuotas:"){
            color = [34,197,94];
        } else if (label === "Quita aplicada:") {
            color = [245, 158, 11]; // NARANJA, igual que el descuento del PDF manual
        } else if (label === "Total a abonar:") {
            color = [34, 197, 94];  // VERDE: es la cifra que el deudor tiene que mirar
        }

        // 3. Aplicamos el color y dibujamos el valor UNA SOLA VEZ
        doc.setTextColor(...color);
        doc.setFont("helvetica", "bold");
        doc.text(val, M + 60, ry);
    });

    y += altoCondiciones + 4;   // recuadro + 4 de separación
    // Cuotas Uala: solo aplica a préstamos/cuotificaciones, sin quita
    y = bloquePago(doc, y, "prestamo", false);
    // `bloquePago` deja 7 mm hasta el bloque siguiente. Con quita se bajan a 4, la misma
    // separación que ya usan los demás recuadros de este documento. Es fondo vacío: el
    // recuadro de pago no cambia de alto ni se mueve ninguno de sus textos.
    if (hayQuita) y -= 3;

    const clausulas = [
        CLAUSULA_PAGO_EN_CUOTAS,
        CLAUSULA_COMPROBANTE_CUOTAS,
        "3. La actualización en BCRA depende de los tiempos del organismo (60 días aprox).",
        "4. Este documento es una propuesta de pago sujeta a aprobación final.",
        "5. Libre deuda: Una vez abonada la ultima cuota, solicite el libre deuda a hola@Ualá.com.ar"
    ];
    y = bloqueTerminos(doc, clausulas, y);
    // Mismo criterio que arriba: con quita la separación entre términos y firmas pasa de
    // 6 a 4 mm. Son los últimos 2 de los 12 que hay que devolver.
    if (hayQuita) y -= 2;
    bloqueFiremas(doc, y);
    piePDF(doc, nroAcuerdo); // Usamos el mismo nroAcuerdo de arriba

    doc.save(`Plan_Cuotas_${nombre.replace(/\s+/g, "_")}.pdf`);
}
/** Valida el importe manual contra el tope de capital y devuelve una foto canónica para el PDF. */
function opcionManualAutorizada(datos, montoPagar) {
    const tope = PropuestaCore.topeQuitaPorMora(datos.diasMora);
    if (tope === null) {
        return { ok: false, motivo: "Cancelación con quita disponible desde 30 días de mora." };
    }

    const pagoUnico = PropuestaCore.opcionesQuita(datos).pagoUnico;
    if (!pagoUnico.disponible) return { ok: false, motivo: pagoUnico.motivo };

    const saldoTotal = Number(datos.saldoTotal);
    const capital = Number(datos.capital);
    // Lo que el deudor transfiere nunca lleva centavos: se sube al peso entero.
    const montoTotal = PropuestaCore.pesosArriba(Number(montoPagar));
    const pagoMinimo = PropuestaCore.pesosArriba(capital * (1 - tope / 100));
    const pagoMaximo = PropuestaCore.pesosArriba(saldoTotal);
    if (!Number.isFinite(montoTotal) || montoTotal < pagoMinimo || montoTotal > pagoMaximo) {
        return {
            ok: false,
            motivo: `Para ${datos.diasMora} días de mora, el monto debe estar entre $${pagoMinimo.toLocaleString("es-AR")} y $${pagoMaximo.toLocaleString("es-AR")}.`
        };
    }

    const descuentoCapital = Math.max(0, capital - montoTotal);
    const interesesCondonados = Math.max(0, saldoTotal - Math.max(capital, montoTotal));
    const quita = Number((descuentoCapital / capital * 100).toFixed(2));
    const opcion = {
        id: `pago_unico-manual-${montoTotal}`,
        modalidad: "pago_unico",
        quita,
        esPagoTotal: montoTotal >= saldoTotal,
        quitaSobreTotal: Math.max(0, Number(((1 - montoTotal / saldoTotal) * 100).toFixed(2))),
        cuotas: 1,
        saldoTotal,
        capital,
        interesesCondonados,
        descuentoCapital,
        totalObjetivo: montoTotal,
        valorCuota: montoTotal,
        montoTotal,
        cobroInicial: montoTotal,
        recuperacionSobreTotal: montoTotal / saldoTotal * 100
    };
    return { ok: true, opcion };
}

// ==========================================
// 5. GENERACIÓN PDF MANUAL (FORMATO UNIFICADO)
// ==========================================
function generarPDFPuroManual() {
    // 1. Capturar datos
    const nombre = document.getElementById("nombreManualInput")?.value || "Cliente";
    const dni = document.getElementById("dniManualInput")?.value || "---";
    let saldoTotalStr = document.getElementById("saldoManualInput")?.value;
    let capitalStr = document.getElementById("capitalManualInput")?.value;
    let pagoStr = document.getElementById("pagoManualInput")?.value;
    let moraStr = document.getElementById("moraManualInput")?.value;
    
    if (!saldoTotalStr || !capitalStr || !pagoStr || !moraStr) {
        const falta = [["saldoManualInput", saldoTotalStr], ["capitalManualInput", capitalStr],
            ["moraManualInput", moraStr], ["pagoManualInput", pagoStr]].find(([, v]) => !v)[0];
        errorEnCampo(falta, "Completá este dato: saldo total, capital, días de mora y monto a cancelar son obligatorios.");
        return;
    }

    // Tipo de producto: préstamo o tarjeta
    var tipo;
    var selManual = document.getElementById("tipoProductoManual");
    if (selManual && selManual.value === "tarjeta") {
        tipo = "tarjeta";
    } else {
        tipo = "prestamo";
    }

    // 2. Limpieza EXTREMA de números
    function limpiarPlata(valor) {
        return PropuestaCore.parseMonto(valor);
    }

    const saldoTotal = limpiarPlata(saldoTotalStr);
    const capital = limpiarPlata(capitalStr);
    const montoIngresado = limpiarPlata(pagoStr);
    // Solo dígitos: "-200" o "20a" no son una mora válida (antes se leía como 200).
    const mora = /^\d+$/.test(moraStr.trim()) ? parseInt(moraStr, 10) : NaN;
    
    if (isNaN(saldoTotal) || isNaN(capital) || isNaN(montoIngresado) || isNaN(mora)) {
        const malo = [["saldoManualInput", saldoTotal], ["capitalManualInput", capital],
            ["moraManualInput", mora], ["pagoManualInput", montoIngresado]].find(([, v]) => isNaN(v))[0];
        errorEnCampo(malo, malo === "moraManualInput"
            ? "Los días de mora van solo con números, sin signos ni letras."
            : "Monto inválido: usá punto para miles y coma para centavos, por ejemplo 950.000,33.");
        return;
    }

    const autorizacion = opcionManualAutorizada({ saldoTotal, capital, diasMora: mora, tipo }, montoIngresado);
    if (!autorizacion.ok) {
        errorEnCampo("pagoManualInput", autorizacion.motivo);
        return;
    }

    const fechaVencStr = document.getElementById("fechaVencManualInput")?.value || "";
    const venc = PropuestaCore.validarFechaVenc(fechaVencStr, new Date());
    if (!venc.ok) {
        errorEnCampo("fechaVencManualInput", venc.motivo);
        return;
    }
    generarPDFCancelacionManual({ nombre, dni, tipo, opcion: autorizacion.opcion, fechaVencStr });
}

// En FDP manda el monto que aprobó el banco: el descuento y los intereses condonados salen de él.
function opcionFueraDePauta({ saldoTotal, capital }, montoAprobado) {
    if (!Number.isFinite(saldoTotal) || !Number.isFinite(capital) || capital <= 0 || capital > saldoTotal) {
        return { ok: false, motivo: "Ingresá saldo total y capital válidos, mayores a cero. El capital no puede superar el saldo total." };
    }
    // Lo que paga el deudor sube siempre al peso entero (ver PropuestaCore.pesosArriba).
    const pagoPesos = PropuestaCore.pesosArriba(montoAprobado);
    const maximo = PropuestaCore.pesosArriba(saldoTotal);
    if (!Number.isFinite(pagoPesos) || pagoPesos <= 0 || pagoPesos > maximo) {
        return { ok: false, motivo: `Ingresá el monto aprobado: mayor a cero y hasta $${maximo.toLocaleString("es-AR")} (el saldo total).` };
    }
    const descuentoCapital = Math.max(0, capital - pagoPesos);
    return { ok: true, opcion: {
        saldoTotal, capital,
        quita: Number((descuentoCapital / capital * 100).toFixed(2)),
        interesesCondonados: Math.max(0, saldoTotal - Math.max(capital, pagoPesos)),
        descuentoCapital,
        montoTotal: pagoPesos
    } };
}

function actualizarResumenFDP() {
    const monto = (id) => PropuestaCore.parseMonto(document.getElementById(id).value);
    const resultado = opcionFueraDePauta({ saldoTotal: monto("saldoFDPInput"), capital: monto("capitalFDPInput") },
        monto("montoFDPInput"));
    const importe = (valor) => `$${valor.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const opcion = resultado.opcion;
    document.getElementById("resumenFDP").textContent = resultado.ok
        ? `Monto final a abonar: $${opcion.montoTotal.toLocaleString("es-AR")}\nIntereses condonados: ${importe(opcion.interesesCondonados)}\nDescuento sobre capital: ${opcion.quita}% (${importe(opcion.descuentoCapital)})`
        : resultado.motivo;
    return resultado;
}

function generarPDFFDP() {
    const nombre = document.getElementById("nombreFDPInput").value.trim();
    const dni = document.getElementById("dniFDPInput").value.trim();
    const tipo = document.getElementById("tipoProductoFDP").value;
    if (!nombre || !dni || !["prestamo", "tarjeta"].includes(tipo)) {
        errorEnCampo(!nombre ? "nombreFDPInput" : !dni ? "dniFDPInput" : "tipoProductoFDP",
            "Completá el nombre, el DNI y el tipo de producto del deudor.");
        return;
    }
    const resultado = actualizarResumenFDP();
    if (!resultado.ok) {
        // El resumen ya muestra el motivo; el error va al campo que lo provoca.
        errorEnCampo(/monto aprobado/i.test(resultado.motivo) ? "montoFDPInput" : "saldoFDPInput", resultado.motivo);
        return;
    }
    const fechaVencStr = document.getElementById("fechaVencFDPInput").value;
    const venc = PropuestaCore.validarFechaVenc(fechaVencStr, new Date());
    if (!venc.ok) {
        errorEnCampo("fechaVencFDPInput", venc.motivo);
        return;
    }
    generarPDFCancelacionManual({ nombre, dni, tipo, opcion: resultado.opcion, fechaVencStr, fueraDePauta: true });
}

function generarPDFCancelacionManual({ nombre, dni, tipo, opcion, fechaVencStr, fueraDePauta = false }) {
    const formatoManual = (monto) => `$${monto.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    let fechaTexto = "";
    if (fechaVencStr) {
        const partes = fechaVencStr.split("-");
        fechaTexto = `${partes[2]}/${partes[1]}/${partes[0]}`;
    } else {
        let hoy = new Date();
        hoy.setDate(hoy.getDate() + 2);
        fechaTexto = hoy.toLocaleDateString("es-AR");
    }

    // 4. CREACIÓN DEL PDF (DISEÑO ESTANDARIZADO)
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
    const W = 210, M = 20;
    
    // Encabezado global
    const tituloDoc = tipo === "tarjeta" ? "PROPUESTA DE PAGO ÚNICO — TARJETA" : "PROPUESTA DE PAGO ÚNICO — PRÉSTAMO";
    if (typeof encabezadoPDF === "function") {
        encabezadoPDF(doc, tituloDoc);
    }
    const nroAcuerdo = (fueraDePauta ? "FDP-" : "MAN-") + new Date().getFullYear() + "-" + String(Math.floor(Math.random() * 90000) + 10000);

    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text("N° " + nroAcuerdo, 190, 30, { align: "right" });
    
    let y = 44;

    // Bloque Datos del Titular
    doc.setFillColor(30, 41, 59);
    doc.roundedRect(M, y, W - M * 2, 28, 3, 3, "F");
    doc.setTextColor(56, 189, 248);
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.text("DATOS DEL TITULAR", M + 6, y + 8);
    doc.setTextColor(255, 255, 255);
    doc.text(`Nombre: ${nombre.toUpperCase()}`, M + 6, y + 17, { maxWidth: W - M * 2 - 12 });
    doc.text(`DNI: ${dni}`, M + 6, y + 24);

    // La cláusula 7 suma 9 mm al bloque de términos. Se devuelven de fondo vacío, igual que
    // en los otros dos PDF: las separaciones entre recuadros bajan de 8 y 7 a 4 mm, que es
    // la que ya usan los otros dos documentos desde la Task 9. Ningún texto se mueve
    // respecto del borde de su propio recuadro.
    y += 32;   // recuadro de 28 + 4 de separación

    // Bloque Condiciones
    doc.setFillColor(30, 41, 59);
    doc.roundedRect(M, y, W - M * 2, 58, 3, 3, "F");
    doc.setTextColor(56, 189, 248);
    doc.text("CONDICIONES DEL ACUERDO", M + 6, y + 8);

    const tipoDesc = fueraDePauta ? "Fuera de pauta (FDP)" : "Cancelación con quita";

    const items = [
        ["Tipo:", tipoDesc],
        ["Saldo Total Actual:", formatoManual(opcion.saldoTotal)],
        ["Saldo capital:", formatoManual(opcion.capital)],
        ["Intereses condonados:", formatoManual(opcion.interesesCondonados)],
        ["Descuento sobre capital:", `${opcion.quita}% (${formatoManual(opcion.descuentoCapital)})`],
        ["Monto final a abonar:", `$${opcion.montoTotal.toLocaleString("es-AR")}`],
        ["Vencimiento:", fechaTexto]
    ];

    items.forEach(([label, val], i) => {
        const ry = y + 17 + i * 6;
        
        // Etiqueta en gris
        doc.setTextColor(148, 163, 184);
        doc.setFont("helvetica", "normal");
        doc.text(label, M + 6, ry);

        // Lógica de colores para los montos importantes
        let color = [255, 255, 255]; 
        
        if (label === "Monto final a abonar:" || label === "Vencimiento:") {
            color = [34, 197, 94]; // VERDE
        } else if (label === "Descuento sobre capital:") {
            color = [245, 158, 11]; // AMARILLO/NARANJA
        }

        doc.setTextColor(...color);
        doc.setFont("helvetica", "bold");
        doc.text(val, M + 60, ry);
    });

    y += 62;   // recuadro de 58 + 4 de separación

    // ¿Hay quita?
    // - Monto a cancelar IGUAL al Saldo Total Actual (con intereses) → SIN quita (pago completo).
    // - Monto a cancelar MENOR que el Saldo Total Actual → CON quita (hubo descuento).
    const conQuita = PropuestaCore.conQuitaEfectiva(opcion);

    // Llamada a los bloques comunes con tipo de producto + flag de quita
    y = bloquePago(doc, y, tipo, conQuita); 

    y = bloqueTerminos(doc, CLAUSULAS_CANCELACION, y);
    bloqueFiremas(doc, y);
    piePDF(doc, nroAcuerdo);

    doc.save(`Acuerdo_${fueraDePauta ? "FDP" : "Manual"}_${nombre.replace(/\s+/g, "_")}.pdf`);
}
