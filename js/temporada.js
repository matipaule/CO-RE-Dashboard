/**
 * Tema de fiestas: decide si está activo, maneja el botón del encabezado, la nieve y los
 * adornos de los PDF. La decisión inicial la toma el script inline del <head> (para que no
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

  // ---------- PDF ----------
  // Se envuelven encabezadoPDF y piePDF de script.js: solo se agrega dibujo encima, el
  // contenido del acuerdo no cambia. El texto del WhatsApp no se toca.
  function adornarEncabezado(doc) {
    // Copitos en la franja roja, lejos del título.
    doc.setFillColor(255, 255, 255);
    [[84, 8, .6], [96, 18, .5], [108, 6, .7], [120, 27, .5], [132, 12, .6], [92, 30, .4],
     [140, 24, .5], [102, 13, .4], [114, 20, .6], [126, 5, .4], [148, 9, .5], [80, 24, .5]]
      .forEach(([x, y, r]) => doc.circle(x, y, r, "F"));

    // Gorrito sobre la esquina del logo.
    doc.setFillColor(153, 27, 27);
    doc.triangle(17.5, 9.5, 29.5, 9.5, 33.5, 2.2, "F");
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(16.5, 8.6, 14, 2.6, 1.2, 1.2, "F");
    doc.circle(33.8, 2.2, 1.4, "F");

    // Guirnalda colgando del borde inferior de la franja.
    const W = 210, base = 36, sag = 3.2, paso = 17.5;
    doc.setDrawColor(36, 92, 60);
    doc.setLineWidth(0.5);
    const colores = [[229, 72, 77], [242, 193, 78], [63, 184, 113], [96, 165, 250]];
    let i = 0;
    for (let x = 0; x < W; x += paso) {
      const pts = [];
      for (let k = 0; k <= 10; k++) {
        const t = k / 10;
        pts.push([x + paso * t, base + Math.sin(Math.PI * t) * sag]);
      }
      for (let k = 1; k < pts.length; k++) doc.line(pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1]);
      const [r, g, b] = colores[i++ % colores.length];
      doc.setFillColor(r, g, b);
      doc.ellipse(x + paso / 2, base + sag + 1.6, 0.95, 1.3, "F");
    }
  }

  function arbolito(doc, x, yBase, h) {
    doc.setFillColor(47, 158, 91);
    doc.triangle(x - h * 0.42, yBase - h * 0.2, x + h * 0.42, yBase - h * 0.2, x, yBase - h * 0.75, "F");
    doc.triangle(x - h * 0.34, yBase - h * 0.5, x + h * 0.34, yBase - h * 0.5, x, yBase - h * 0.98, "F");
    doc.setFillColor(138, 90, 59);
    doc.rect(x - h * 0.07, yBase - h * 0.2, h * 0.14, h * 0.16, "F");
    doc.setFillColor(242, 193, 78);
    doc.circle(x, yBase - h * 0.98, h * 0.07, "F");
  }

  function adornarPie(doc) {
    arbolito(doc, 11, 295.5, 11);
    arbolito(doc, 199, 295.5, 11);
    doc.setFontSize(7);
    doc.setTextColor(242, 193, 78);
    doc.text("Felices fiestas", 199, 286.2, { align: "right" });
  }

  function envolverPDF() {
    if (typeof window.encabezadoPDF === "function") {
      const original = window.encabezadoPDF;
      window.encabezadoPDF = function (doc) {
        const r = original.apply(this, arguments);
        if (estaActiva()) { try { adornarEncabezado(doc); } catch (e) { /* adorno opcional */ } }
        return r;
      };
    }
    if (typeof window.piePDF === "function") {
      const original = window.piePDF;
      window.piePDF = function (doc) {
        const r = original.apply(this, arguments);
        if (estaActiva()) { try { adornarPie(doc); } catch (e) { /* adorno opcional */ } }
        return r;
      };
    }
  }

  function iniciar() {
    const btn = document.getElementById("btnFiestas");
    if (btn) btn.addEventListener("click", alternar);
    envolverPDF();
    aplicar(estaActiva());
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();

  return { enVentana, activa, alternar };
})();
