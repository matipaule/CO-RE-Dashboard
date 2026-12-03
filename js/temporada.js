/**
 * Tema de fiestas (solo pantalla): decide si está activo y maneja el botón del encabezado y la
 * decoración. La decisión inicial la toma el script inline del <head> (para que no
 * parpadee); acá se reusa la misma regla.
 *
 * Preferencia en localStorage "co_re_temporada": "on" | "off" | (vacío = automático).
 * Automático = del 1 de diciembre al 6 de enero inclusive.
 */
window.Temporada = (function () {
  const CLAVE = "co_re_temporada";

  function enVentana(hoy) {
    const m = hoy.getMonth(), d = hoy.getDate();
    return m === 11 || (m === 0 && d <= 6);
  }

  function preferencia() {
    try { return localStorage.getItem(CLAVE) || ""; } catch (e) { return ""; }
  }

  function activa(hoy, pref) {
    if (pref === "on") return true;
    if (pref === "off") return false;
    return enVentana(hoy);
  }

  const raiz = document.documentElement;
  const estaActiva = () => raiz.dataset.temporada === "navidad";

  // ---------- Decoración de pantalla ----------
  // Nieve, guirnalda y paisaje son elementos que se crean al prender y se sacan al apagar.
  // La nieve es CSS puro (posiciones por múltiplos: parecen al azar y no saltan).
  const PINO = "M0-60 13-36H7L20-14H11L26 12H-26L-11-14H-20L-7-36H-13z";
  const ARBOLES = [[90, 112, 1], [170, 118, .7], [560, 128, .8], [640, 122, 1.1], [860, 108, .75], [1230, 98, .8], [1310, 108, 1.15]];
  let decoracion = [];

  function crear(tag, clase, html) {
    const el = document.createElement(tag);
    el.className = clase;
    el.setAttribute("aria-hidden", "true");
    if (html) el.innerHTML = html;
    return el;
  }

  function prenderDecoracion() {
    if (decoracion.length) return;
    let copos = "";
    for (let i = 0; i < 34; i++) {
      const lado = 12 + (i % 4) * 3;
      copos += `<i style="left:${(i * 37) % 100}%;width:${lado}px;height:${lado}px;` +
        `opacity:${(0.22 + (i % 4) * 0.08).toFixed(2)};animation-duration:${16 + ((i * 7) % 13)}s;` +
        `animation-delay:-${(i * 13) % 23}s"></i>`;
    }
    const nieve = crear("div", "navidad-nieve", copos);

    const luces = crear("div", "navidad-luces", "<i></i>".repeat(60));   // 60 x 48px cubre 2880px

    const arboles = ARBOLES.map(([x, y, k]) =>
      `<g transform="translate(${x} ${y}) scale(${k})"><rect x="-4" y="10" width="8" height="14" fill="#4b3325"/>` +
      `<path d="${PINO}" fill="#146b4c"/><path d="M0-60 13-36Q6-40 0-37T-13-36z" fill="#dce8ef"/></g>`).join("");
    const svg = `<svg class="navidad-paisaje" viewBox="0 0 1440 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true">` +
      `<path d="M0 120C240 60 420 150 700 105S1180 60 1440 115V200H0z" fill="#1f2c3a"/>${arboles}` +
      `<path d="M0 158C300 105 520 180 820 145S1260 120 1440 160V200H0z" fill="#dce8ef" opacity=".9"/></svg>`;
    const tmp = document.createElement("div");
    tmp.innerHTML = svg;
    const paisajeSvg = tmp.firstChild;

    document.body.prepend(nieve, paisajeSvg);
    const header = document.querySelector("header");
    if (header) header.appendChild(luces);
    decoracion = [nieve, paisajeSvg, luces];
  }

  function apagarDecoracion() {
    decoracion.forEach((el) => el.remove());
    decoracion = [];
  }

  function aplicar(on) {
    if (on) raiz.dataset.temporada = "navidad";
    else delete raiz.dataset.temporada;
    if (on) prenderDecoracion();
    else apagarDecoracion();
    const btn = document.getElementById("btnFiestas");
    if (btn) {
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      const txt = btn.querySelector(".btn-fiestas-texto");
      if (txt) txt.textContent = on ? "Fiestas: sí" : "Fiestas: no";
    }
  }

  function alternar() {
    const on = !estaActiva();
    // Si coincide con lo automático, se borra la preferencia: el año que viene vuelve sola.
    const auto = enVentana(new Date());
    try {
      if (on === auto) localStorage.removeItem(CLAVE);
      else localStorage.setItem(CLAVE, on ? "on" : "off");
    } catch (e) { /* sin storage: el cambio dura hasta recargar */ }
    aplicar(on);
  }

  // Los PDF no llevan adornos de fiestas: son documentos del acuerdo, la temporada es solo de pantalla.

  function iniciar() {
    const btn = document.getElementById("btnFiestas");
    if (btn) btn.addEventListener("click", alternar);
    aplicar(estaActiva());
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();

  return { enVentana, activa, alternar };
})();
