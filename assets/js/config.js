/*! Copyright (c) 2026 Trinova Studio. Todos los derechos reservados. Ver LICENSE. */
/* Conexión con Supabase (base de datos y cuentas de clientes).
   Se rellena con los datos del proyecto: Supabase → Project Settings → API.
   - url: «Project URL».
   - clave: la clave PUBLICABLE («publishable» o «anon public»). Está pensada
     para ir en la web; lo que protege los datos son las reglas de
     supabase/esquema.sql.
   NUNCA pongas aquí la clave secreta («secret» o «service_role»).
   Si se dejan vacías, la web funciona igual pero sin cuentas.
   - turnstile: clave de SITIO (pública) del CAPTCHA de Cloudflare Turnstile.
     Con ella, los pedidos se envían a la función «crear-pedido», que comprueba
     el CAPTCHA antes de guardarlos (supabase/LEEME.md, apartado 8). Vacía:
     sin CAPTCHA, el pedido se guarda directamente como antes.
     La clave SECRETA de Turnstile va solo en Supabase, nunca aquí. */
window.MF_SUPABASE = {
  url: 'https://baiwvandtpuaulsfekos.supabase.co',
  clave: 'sb_publishable_ToztrOSzooYQWKbqkoVtFg_VVebCNdP',
  turnstile: '',
};
