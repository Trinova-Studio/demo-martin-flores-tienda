/*! Copyright (c) 2026 Trinova Studio. Todos los derechos reservados. Ver LICENSE. */
/* Contacto: validación del formulario y alternativa por WhatsApp con el mismo mensaje. */
document.addEventListener('DOMContentLoaded', () => {
  'use strict';
  const { $, enlaceWhatsApp, ICONOS } = window.MF;
  const form = $('#form-contacto');

  const reglas = {
    'c-nombre': v => v.trim().length >= 2 || 'Escribe tu nombre.',
    'c-telefono': v => !v.trim() || /^(\+34\s?)?[6789]\d{2}\s?\d{3}\s?\d{3}$/.test(v.trim()) || 'Ese teléfono no parece correcto (9 cifras).',
    'c-email': v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) || 'Escribe un correo válido.',
    'c-mensaje': v => v.trim().length >= 10 || 'Cuéntanos un poco más (mínimo 10 caracteres).',
  };
  const validar = id => {
    const c = $('#' + id), r = reglas[id](c.value), m = $('#e-' + id);
    c.setAttribute('aria-invalid', r !== true);
    m.hidden = r === true;
    m.textContent = r === true ? '' : r;
    return r === true;
  };
  Object.keys(reglas).forEach(id => $('#' + id).addEventListener('blur', e => { if (e.target.value) validar(id); }));

  // El botón de WhatsApp lleva lo que se haya escrito
  const wa = $('#c-whatsapp');
  wa.insertAdjacentHTML('afterbegin', ICONOS.whatsapp);
  const actualizarWa = () => {
    const motivo = $('input[name="motivo"]:checked').value;
    const msg = $('#c-mensaje').value.trim();
    wa.href = enlaceWhatsApp(`Hola, os escribo por: ${motivo}.${msg ? '\n' + msg : ''}`);
  };
  form.addEventListener('input', actualizarWa);
  form.addEventListener('change', actualizarWa);
  actualizarWa();

  form.addEventListener('submit', e => {
    e.preventDefault();
    const malos = Object.keys(reglas).filter(id => !validar(id));
    const acepto = $('#c-acepto').checked;
    $('#e-c-acepto').hidden = acepto;
    $('#e-c-acepto').textContent = acepto ? '' : 'Necesitamos que aceptes la política de privacidad.';
    $('#c-acepto').setAttribute('aria-invalid', !acepto);
    if (malos.length || !acepto) { (malos.length ? $('#' + malos[0]) : $('#c-acepto')).focus(); return; }
    $('#exito-nombre').textContent = $('#c-nombre').value.trim().split(/\s+/)[0];
    form.hidden = true;
    $('#exito').hidden = false;
    $('#exito').focus();
  });
});
