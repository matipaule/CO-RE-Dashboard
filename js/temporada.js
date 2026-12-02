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

  // ---------- Nieve ----------
  let nieve = null;

  function prenderNieve() {
    if (nieve || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = document.createElement("canvas");
    canvas.className = "nieve";
    canvas.setAttribute("aria-hidden", "true");
    document.body.prepend(canvas);
    const ctx = canvas.getContext("2d");
    let ancho = 0, alto = 0, copos = [], frame = 0, ultimo = 0;

    function medir() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ancho = window.innerWidth;
      alto = window.innerHeight;
      canvas.width = ancho * dpr;
      canvas.height = alto * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cantidad = Math.round(Math.min(110, (ancho * alto) / 14000));
      copos = Array.from({ length: cantidad }, () => nuevoCopo(true));
    }

    function nuevoCopo(enCualquierAltura) {
      const r = 0.8 + Math.random() * 2.2;
      return {
        x: Math.random() * ancho,
        y: enCualquierAltura ? Math.random() * alto : -6,
        r,
        vy: 14 + r * 12 + Math.random() * 10,      // px por segundo: los grandes caen más rápido
        fase: Math.random() * Math.PI * 2,
        amp: 6 + Math.random() * 16,
        alfa: 0.35 + Math.random() * 0.5
      };
    }

    function dibujar(t) {
      const dt = Math.min(0.05, (t - (ultimo || t)) / 1000);
      ultimo = t;
      ctx.clearRect(0, 0, ancho, alto);
      for (const c of copos) {
        c.y += c.vy * dt;
        c.fase += dt * 0.9;
        if (c.y > alto + 6) Object.assign(c, nuevoCopo(false));
        const x = c.x + Math.sin(c.fase) * c.amp;
        ctx.beginPath();
        ctx.arc(x, c.y, c.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(238, 244, 251, ${c.alfa})`;
        ctx.fill();
      }
      frame = requestAnimationFrame(dibujar);
    }

    function visibilidad() {
      cancelAnimationFrame(frame);
      ultimo = 0;
      if (!document.hidden) frame = requestAnimationFrame(dibujar);
    }

    medir();
    window.addEventListener("resize", medir);
    document.addEventListener("visibilitychange", visibilidad);
    frame = requestAnimationFrame(dibujar);
    nieve = {
      apagar() {
        cancelAnimationFrame(frame);
        window.removeEventListener("resize", medir);
        document.removeEventListener("visibilitychange", visibilidad);
        canvas.remove();
        nieve = null;
      }
    };
  }

  function aplicar(on) {
    if (on) raiz.dataset.temporada = "navidad";
    else delete raiz.dataset.temporada;
    if (on) prenderNieve();
    else if (nieve) nieve.apagar();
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
