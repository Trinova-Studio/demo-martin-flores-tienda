# Conectar las cuentas de cliente (Supabase)

La web ya trae todo el código de las cuentas. Mientras `assets/js/config.js` esté vacío, funciona como antes, sin cuentas. Para activarlas:

## 1. Crear el proyecto (lo hace la persona dueña de la cuenta)
1. Entra en https://supabase.com y crea una cuenta (plan gratuito).
2. **New project**: nombre `martin-flores`, contraseña de la base de datos (guárdala en un sitio seguro, no hace falta dársela a nadie) y **región en Europa** (Frankfurt, París o Londres). La política de privacidad dice que los datos están en la UE.

## 2. Crear las tablas
1. Menú **SQL Editor** → **New query**.
2. Pega todo `supabase/esquema.sql` y pulsa **Run**. Debe decir «Success».

## 3. Direcciones de la web
**Authentication → URL Configuration**:
- **Site URL**: `https://trinova-studio.github.io/demo-martin-flores-tienda/`
- **Redirect URLs**: añade `https://trinova-studio.github.io/demo-martin-flores-tienda/**` y, para probar en el ordenador, `http://localhost:5174/**`.

## 4. Correo de confirmación
**Authentication → Sign In / Providers → Email**: deja activado **Confirm email**.
El correo gratuito de Supabase envía pocos mensajes por hora (suficiente para la demo). Para la web real hay que poner un SMTP propio (por ejemplo Brevo o Resend) en **Authentication → Emails → SMTP Settings**, y traducir las plantillas al español en **Email Templates**.

## 5. Entrar con Google (opcional, se puede hacer después)
1. En https://console.cloud.google.com → crea un proyecto → **APIs y servicios → Pantalla de consentimiento de OAuth** (tipo «Externo», nombre «Martín Flores»).
2. **Credenciales → Crear credenciales → ID de cliente de OAuth** → «Aplicación web».
   - **URI de redireccionamiento autorizados**: la que muestra Supabase en **Authentication → Sign In / Providers → Google** (termina en `/auth/v1/callback`).
3. Copia el **ID de cliente** y el **secreto** en esa pantalla de Supabase y activa Google. El secreto lo pega la persona dueña de la cuenta; no hace falta pasárselo a nadie.

Mientras no se active, el botón «Continuar con Google» avisa de que aún no está disponible.

## 6. Conectar la web
**Project Settings → API** (o **Data API**): copia
- **Project URL** → `url` en `assets/js/config.js`
- la clave **publishable** (o **anon public**) → `clave` en `assets/js/config.js`

⚠️ **Nunca** la clave **secret / service_role**: esa da acceso a todo.

## 7. Dar acceso al panel a la tienda
1. En la web, crea la cuenta de la tienda (icono de la persona → Crear cuenta) y confirma el correo.
2. En **SQL Editor**, ejecuta (con ese correo):
   ```sql
   update public.perfiles set es_tienda = true where email = 'correo-de-la-tienda@ejemplo.com';
   ```
3. Al entrar con esa cuenta aparece **Panel de la tienda** en el desplegable (`panel.html`).

## Antes de usarla de verdad (no solo demo)
- Revisar y completar `privacidad.html` (CIF, datos registrales) y añadir aviso legal.
- Pasarela de pago (Redsys/Bizum o Stripe). Hoy el pedido se registra sin cobrar.
- Calcular precios y total en el servidor (función de Supabase) para que nadie pueda cambiarlos desde el navegador. En la demo los manda la web.
- SMTP propio y plantillas de correo en español.
