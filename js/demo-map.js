/* ============================================================
   HOMELY · demo-map.js — Mapa de demostración (SVG)
   Componente visual: cuadrícula, calles, ruta y pins.
   NO usa GPS ni APIs externas — todo es simulación etiquetada.
   ============================================================ */

const W = 640, H = 380;

/**
 * Crea un DemoMap.
 * @param {HTMLElement} container
 * @param {{lat:number,lng:number}} origin      técnico (inicio)
 * @param {{lat:number,lng:number}} destination cliente (destino)
 */
export class DemoMap {
  constructor(container, { origin, destination, etaMinutes = 12 } = {}) {
    this.container = container;
    this.eta = etaMinutes;
    this.o = this._pt(origin || { lat: 13.7120, lng: -89.2310 });
    this.d = this._pt(destination || { lat: 13.7083, lng: -89.2351 });
    // Ruta orgánica en "L" con curva (dos tramos por "calles")
    this.mid = { x: this.o.x, y: this.d.y };
    this.route = this._route();
    this._render();
  }

  /** Convierte lat/lng a coordenadas del lienzo normalizando al bounding box. */
  _pt({ lat, lng }) {
    const pad = 60;
    const lats = [lat, 13.7083, 13.7120];
    const lngs = [lng, -89.2351, -89.2310];
    const minLat = Math.min(...lats) - 0.001, maxLat = Math.max(...lats) + 0.001;
    const minLng = Math.min(...lngs) - 0.001, maxLng = Math.max(...lngs) + 0.001;
    return {
      x: pad + ((lng - minLng) / (maxLng - minLng)) * (W - pad * 2),
      y: H - pad - ((lat - minLat) / (maxLat - minLat)) * (H - pad * 2),
    };
  }

  /** Polilínea con esquinas suavizadas entre origen y destino. */
  _route() {
    const { o, mid, d } = this;
    const r = 26;
    const p1 = { x: o.x, y: mid.y - (mid.y > o.y ? r : -r) };
    const p2 = { x: o.x + (d.x > o.x ? r : -r), y: mid.y };
    const p3 = { x: d.x, y: mid.y };
    return `M ${o.x} ${o.y} L ${p1.x} ${p1.y} Q ${o.x} ${mid.y} ${p2.x} ${p2.y} L ${p3.x} ${p3.y} L ${d.x} ${d.y}`;
  }

  _render() {
    const streets = [];
    for (let i = 1; i < 5; i++) streets.push(`<line x1="${(W / 5) * i}" y1="0" x2="${(W / 5) * i}" y2="${H}" />`);
    for (let i = 1; i < 4; i++) streets.push(`<line x1="0" y1="${(H / 4) * i}" x2="${W}" y2="${(H / 4) * i}" />`);
    const blocks = [];
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 4; j++) {
        if ((i + j) % 3 === 0) blocks.push(`<rect x="${(W / 5) * i + 10}" y="${(H / 4) * j + 10}" width="${W / 5 - 20}" height="${H / 4 - 20}" rx="10" />`);
      }
    }
    this.container.classList.add('demo-map');
    this.container.setAttribute('role', 'img');
    this.container.setAttribute('aria-label', 'Mapa de demostración con la ruta del técnico hacia tu domicilio');
    this.container.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" aria-hidden="true">
        <defs>
          <pattern id="hgrid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="var(--c-outline-var)" stroke-width=".6" opacity=".35"/>
          </pattern>
        </defs>
        <rect width="${W}" height="${H}" fill="url(#hgrid)" opacity=".5"/>
        ${streets.map((s) => `<line ${s.includes('x1') ? s : ''} stroke="var(--c-outline-var)" stroke-width="10" opacity=".38" stroke-linecap="round"/>`).join('')}
        ${blocks.map((b) => `<rect ${b.slice(5).replace('/>', '')} fill="var(--c-surface-cont)" opacity=".5"/>`).join('')}
        <path d="${this.route}" fill="none" stroke="var(--c-action)" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 14" opacity=".9"/>
        <circle cx="${this.o.x}" cy="${this.o.y}" r="9" fill="var(--c-action)"/>
        <circle cx="${this.o.x}" cy="${this.o.y}" r="15" fill="none" stroke="var(--c-action)" stroke-width="2" opacity=".4"/>
        <g id="dm-dest" transform="translate(${this.d.x}, ${this.d.y})">
          <path d="M0 6 C -8 -4 -14 -8 -14 -15 A 9 9 0 0 1 14 -15 C 14 -8 8 -4 0 6 Z" fill="var(--c-petrol)"/>
          <circle cx="0" cy="-15" r="4.5" fill="#fff"/>
        </g>
        <g class="map-pin" id="dm-tech" style="transform: translate(${this.o.x}px, ${this.o.y}px);">
          <g transform="translate(0,0)">
            <circle r="13" fill="var(--c-brand)" stroke="var(--c-surface)" stroke-width="3"/>
            <path d="M-5.5 0.5 L-1.5 4.5 L6 -4" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" transform="translate(0,-1)"/>
          </g>
        </g>
      </svg>
      <div class="absolute top-3 left-3 flex items-center gap-2">
        <span class="badge badge-petrol" style="backdrop-filter:blur(4px);">${this._etaChip()}</span>
        <span class="demo-tag">Ruta simulada</span>
      </div>
      <div class="absolute bottom-3 right-3 flex items-center gap-3 text-[11px] font-semibold px-2.5 py-1.5 rounded-full" style="background:var(--c-surface);color:var(--c-on-surface-var);box-shadow:var(--shadow-card);">
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full" style="background:var(--c-brand)"></span>Técnico</span>
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full" style="background:var(--c-petrol)"></span>Tu domicilio</span>
      </div>`;
    this.techEl = this.container.querySelector('#dm-tech');
  }

  _etaChip() {
    return `<span class="material-symbols-rounded ms-sm">schedule</span> ETA ~${this.eta} min`;
  }

  setEta(min) {
    this.eta = min;
    const chip = this.container.querySelector('.badge-petrol');
    if (chip) chip.innerHTML = this._etaChip();
  }

  /**
   * Mueve al técnico a lo largo de la ruta (t = 0..1).
   * Interpolación simple por los puntos clave de la polilínea.
   */
  setProgress(t) {
    if (!this.techEl) return;
    const clamped = Math.min(1, Math.max(0, t));
    const pts = this._sampleRoute(24);
    const idx = clamped * (pts.length - 1);
    const i0 = Math.floor(idx), i1 = Math.min(pts.length - 1, i0 + 1);
    const f = idx - i0;
    const x = pts[i0].x + (pts[i1].x - pts[i0].x) * f;
    const y = pts[i0].y + (pts[i1].y - pts[i0].y) * f;
    this.techEl.style.transform = `translate(${x}px, ${y}px)`;
  }

  /** Muestrea el path M→L→Q→L→L en N puntos. */
  _sampleRoute(n) {
    const pts = [];
    const o = this.o, mid = this.mid, d = this.d;
    const r = 26;
    const p1 = { x: o.x, y: mid.y - (mid.y > o.y ? r : -r) };
    const p2 = { x: o.x + (d.x > o.x ? r : -r), y: mid.y };
    const seg = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    const quad = (a, c, b, t) => ({
      x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t ** 2 * b.x,
      y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t ** 2 * b.y,
    });
    const c = { x: o.x, y: mid.y };
    const lens = [
      Math.hypot(p1.x - o.x, p1.y - o.y),
      Math.hypot(p2.x - p1.x, p2.y - p1.y) * 0.8,
      Math.hypot(d.x - p3x(), d.y - mid.y),
    ];
    function p3x() { return d.x; }
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      // reparto proporcional aprox: 0-0.35 tramo1+curva, 0.35-0.75 tramo2, 0.75-1 final
      if (u < 0.35) {
        const t = u / 0.35;
        pts.push(t < 0.5 ? seg(o, p1, t * 2) : quad(p1, c, p2, (t - 0.5) * 2));
      } else if (u < 0.8) {
        pts.push(seg(p2, { x: d.x, y: mid.y }, (u - 0.35) / 0.45));
      } else {
        pts.push(seg({ x: d.x, y: mid.y }, d, (u - 0.8) / 0.2));
      }
    }
    void lens;
    return pts;
  }

  /** Animación de avance mientras la pestaña está visible. */
  animate(durationsSec = 40) {
    this.stopAnimate();
    const t0 = performance.now();
    const dur = durationsSec * 1000;
    const tick = (now) => {
      if (document.hidden) { this._raf = requestAnimationFrame(tick); return; }
      const t = Math.min(1, (now - t0) / dur);
      this.setProgress(t);
      this.setEta(Math.max(1, Math.round(this.eta * (1 - t * 0.9))));
      if (t < 1) this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }

  stopAnimate() {
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
  }
}
