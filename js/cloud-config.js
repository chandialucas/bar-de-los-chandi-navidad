/**
 * Configuración opcional de nube (Supabase gratis) para Álbum Digital con QR por 4G/5G.
 *
 * Podés pegar tus credenciales acá antes de subir la web a Netlify/Vercel/tu hosting,
 * o cargarlas en vivo desde el panel de Ajustes (tecla C -> pestaña Nube / QR).
 *
 * Si se dejan vacías, la app funciona igual guardando todo localmente en el navegador (IndexedDB).
 */
export const CLOUD_DEFAULTS = {
  supabaseUrl: '', // Ej: 'https://xxxxxxxxxxxx.supabase.co'
  supabaseAnonKey: '', // Tu clave pública "anon" de Supabase
  storageBucket: 'espejo-fotos',
};
