/**
 * Default theme edition for Bar de los Chandi Magic Mirror (Web).
 * Change DEFAULT_EDITION to 'navidad' for the Christmas package, or switch live in Settings!
 */
export const DEFAULT_EDITION = 'navidad'; // 'neon' | 'navidad'

export const EDITION_PRESETS = {
  neon: {
    id: 'neon',
    label: '⚡ Bar de los Chandi — Neón 80s/90s & Vinilo',
    event_id: 'bar-de-los-chandi',
    event_name: 'BAR DE LOS CHANDI',
    event_subtitle: 'UN LUGAR PARA COMPARTIR CON AMIGOS • 80s & 90s',
    frame_style: 'chandi-neon',
    logo_url: './assets/chandi_logo_neon.png',
    guides: [
      { id: '__guide_1__', isGuide: true, label: 'Guía • 1. Sacá tu foto', url: './assets/guides/neon/guia_01_sacar_foto.jpg' },
      { id: '__guide_2__', isGuide: true, label: 'Guía • 2. Imprimí tu foto', url: './assets/guides/neon/guia_02_imprimir.jpg' },
      { id: '__guide_3__', isGuide: true, label: 'Guía • 3. Manejá la galería', url: './assets/guides/neon/guia_03_galeria.jpg' },
    ],
  },
  navidad: {
    id: 'navidad',
    label: '🎄 Bar de los Chandi — Edición Navideña Neón',
    event_id: 'bar-de-los-chandi-navidad',
    event_name: 'BAR DE LOS CHANDI',
    event_subtitle: 'FELICES FIESTAS • COMPARTIENDO CON AMIGOS',
    frame_style: 'chandi-navidad',
    logo_url: './assets/chandi_logo_navidad.png',
    guides: [
      { id: '__guide_1__', isGuide: true, label: 'Navidad • 1. Sacá tu foto', url: './assets/guides/navidad/guia_01_sacar_foto.jpg' },
      { id: '__guide_2__', isGuide: true, label: 'Navidad • 2. Imprimí tu foto', url: './assets/guides/navidad/guia_02_imprimir.jpg' },
      { id: '__guide_3__', isGuide: true, label: 'Navidad • 3. Manejá la galería', url: './assets/guides/navidad/guia_03_galeria.jpg' },
    ],
  },
};

export function getEditionPreset(edition) {
  return EDITION_PRESETS[edition] || EDITION_PRESETS.neon;
}
