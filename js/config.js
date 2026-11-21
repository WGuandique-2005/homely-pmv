/* ============================================================
   HOMELY · config.js
   ------------------------------------------------------------
   ESTE ES EL ÚNICO ARCHIVO QUE DEBES EDITAR PARA CONECTAR
   TU PROYECTO DE SUPABASE.

   1. Abre tu proyecto en https://supabase.com
   2. Ve a Settings → API
   3. Copia "Project URL" y "anon public" aquí abajo.

   ⚠️ NUNCA pongas la service_role key aquí (esa es secreta y
      debe vivir solo en servidores). La clave "anon" es pública
      por diseño: la seguridad real la impone el RLS de tu BD.
   ============================================================ */

export const SUPABASE_URL = 'https://eskbqsgebqydgsgkljkw.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_LQxdraoVs_BKpTy1770hJw_jcRfATgy';

export const APP = {
  name: 'Homely',
  tagline: 'Tu casa en buenas manos',
  currency: 'USD',
  termsVersion: 'v1',
  country: 'El Salvador',
  // Coordenadas centrales de San Salvador para el mapa demo
  defaultLat: 13.7083,
  defaultLng: -89.2351,
};
