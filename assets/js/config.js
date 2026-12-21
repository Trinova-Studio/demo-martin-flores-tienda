/* Conexión con Supabase (base de datos y cuentas de clientes).
   Se rellena con los datos del proyecto: Supabase → Project Settings → API.
   - url: «Project URL».
   - clave: la clave PUBLICABLE («publishable» o «anon public»). Está pensada
     para ir en la web; lo que protege los datos son las reglas de
     supabase/esquema.sql.
   NUNCA pongas aquí la clave secreta («secret» o «service_role»).
   Si se dejan vacías, la web funciona igual pero sin cuentas. */
window.MF_SUPABASE = {
  url: 'https://baiwvandtpuaulsfekos.supabase.co',
  clave: 'sb_publishable_ToztrOSzooYQWKbqkoVtFg_VVebCNdP',
};
