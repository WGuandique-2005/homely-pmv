/* ============================================================
   HOMELY · landing-ui.js — Interacciones visuales del index
   (script clásico, sin dependencias). La lógica de datos vive
   en js/pages/landing.js (Supabase) y no se toca aquí.
   1) Tabs de la demo del producto
   2) Acordeón de preguntas frecuentes
   3) Reveal on scroll
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 1) Tabs de la demo del producto ---------- */
  var demo = document.getElementById('product-demo');
  if (demo) {
    var tabs = demo.querySelectorAll('[data-tab]');
    var panels = demo.querySelectorAll('[data-tab-panel]');
    tabs.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-tab');
        tabs.forEach(function (b) {
          var on = b === btn;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        panels.forEach(function (p) {
          p.classList.toggle('active', p.getAttribute('data-tab-panel') === id);
        });
      });
    });
  }

  /* ---------- 2) Acordeón FAQ ---------- */
  document.querySelectorAll('[data-acc-trigger]').forEach(function (trigger) {
    trigger.addEventListener('click', function () {
      var item = trigger.closest('.acc-item');
      if (!item) return;
      var open = item.classList.contains('open');
      // cierra los demás (patrón de un solo abierto)
      item.parentElement.querySelectorAll('.acc-item.open').forEach(function (other) {
        other.classList.remove('open');
        other.querySelector('[data-acc-trigger]')?.setAttribute('aria-expanded', 'false');
      });
      if (!open) {
        item.classList.add('open');
        trigger.setAttribute('aria-expanded', 'true');
      }
    });
  });

  /* ---------- 3) Reveal on scroll ---------- */
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('in'); });
  }
})();
