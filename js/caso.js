/** Ficha de la pestaña, sin persistencia adicional de datos personales. */
window.Caso = (function () {
  // Un dato, todos los campos que lo representan. Se conserva el texto para validar como antes.
  const CAMPOS = {
    nombre: ["nombreInput", "nombreCuotaInput", "nombreManualInput", "nombreFDPInput", "refiPropNombre", "refiConfNombre"],
    dni: ["dniInput", "dniCuotaInput", "dniManualInput", "dniFDPInput"],
    tipo: ["tipoProductoQuita", "tipoProductoCuotas", "tipoProductoManual", "tipoProductoFDP"],
    totalConInteres: ["totalConInteresInput", "saldoInput", "saldoManualInput", "saldoFDPInput", "refiPropMontoTotal", "refiConfMontoTotal"],
    capital: ["capitalInput", "capitalCuotaInput", "capitalManualInput", "capitalFDPInput"],
    diasMora: ["moraInput", "moraInputCuotas", "moraManualInput"],
    fechaInicioMoraISO: ["fechaInicioMoraInput", "fechaInicioMoraInputCuotas"],
    prestamos: ["cantPrestamos", "cantPrestamosCuotas", "refiPropPrestamos", "refiConfPrestamos"],
    cuotificaciones: ["cantCuotificaciones", "cantCuotificacionesCuotas", "refiPropCuotificaciones", "refiConfCuotificaciones"],
    fechaVencISO: ["fechaVencInputQuita", "fechaVencInput", "fechaVencManualInput", "fechaVencFDPInput"],
    refiCuotas: ["refiPropCuotas", "refiConfCuotas"],
    refiValorCuota: ["refiPropValorCuota", "refiConfValorCuota"],
    refiAnticipo: ["refiPropAnticipo", "refiConfAnticipo"],
    refiFecha: ["refiPropFecha", "refiConfFecha"],
    refiDiaVenc: ["refiConfDiaVenc"],
    pagoManual: ["pagoManualInput"],
    montoFDP: ["montoFDPInput"],
  };
  const ECONOMICOS = ["tipo", "totalConInteres", "capital", "diasMora", "fechaInicioMoraISO"];
  const vacio = () => Object.assign(Object.fromEntries(Object.keys(CAMPOS).map((c) => [c, ""])),
    { tipo: "prestamo", prestamos: "0", cuotificaciones: "0" });

  /** Estado y notificaciones sin DOM ni storage: también se usa en tests.html. */
  function crear() {
    let datos = vacio();
    const oyentes = new Set();
    const leer = () => ({ ...datos });
    function aplicar(cambios, reemplazo) {
      const siguiente = reemplazo ? vacio() : leer();
      Object.keys(CAMPOS).forEach((campo) => {
        if (Object.prototype.hasOwnProperty.call(cambios, campo)) {
          siguiente[campo] = String(cambios[campo] == null ? "" : cambios[campo]);
        }
      });
      const campos = Object.keys(CAMPOS).filter((c) => datos[c] !== siguiente[c]);
      if (!campos.length && !reemplazo) return;
      datos = siguiente;
      const evento = { datos: leer(), campos, reemplazo, economico: campos.some((c) => ECONOMICOS.includes(c)) };
      oyentes.forEach((fn) => fn(evento));
    }
    const actualizar = (cambios) => aplicar(cambios, false);
    const cargar = (caso) => aplicar(caso, true);
    const limpiar = () => cargar({});
    function suscribir(fn) { oyentes.add(fn); return () => oyentes.delete(fn); }
    return { leer, actualizar, cargar, limpiar, suscribir };
  }

  /** Corregir el titular nunca altera cifras ni políticas de la opción congelada. */
  function actualizarTitular(foto, datos) {
    return Object.freeze({ ...foto, nombre: datos.nombre.trim(), dni: datos.dni.trim() });
  }

  const actual = crear();
  function iniciar(doc) {
    function reflejar() {
      const datos = actual.leer();
      Object.entries(CAMPOS).forEach(([campo, ids]) => ids.forEach((id) => {
        const el = doc.getElementById(id);
        if (el && el.value !== datos[campo]) el.value = datos[campo];
      }));
    }
    // Escribir value no dispara input/change: no hay recursión ni invalidaciones duplicadas.
    actual.suscribir(reflejar);
    Object.entries(CAMPOS).forEach(([campo, ids]) => ids.forEach((id) => {
      const el = doc.getElementById(id);
      if (!el) return;
      const editar = () => actual.actualizar({ [campo]: el.value });
      el.addEventListener("input", editar);
      el.addEventListener("change", editar);
    }));
    reflejar();
  }
  // Los scripts se cargan al pie del HTML; el arnés de tests solo usa la lógica pura.
  if (window.document && document.getElementById("nuevoCaso")) iniciar(document);
  return { ...actual, crear, CAMPOS, actualizarTitular };
})();
