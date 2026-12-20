/**
 * Cohesive geometric line + duotone SVG fantasy icon library for Pastel Stormblade 3D.
 * Replaces raw OS Unicode emojis across HUD chrome, skill discs, potions, modals, and map pins.
 */

export type UiIconName =
  | 'sword'
  | 'swords'
  | 'dagger'
  | 'spear'
  | 'bow'
  | 'staff'
  | 'shield'
  | 'shuriken'
  | 'wind'
  | 'fire'
  | 'water'
  | 'thunder'
  | 'earth'
  | 'snow'
  | 'holy'
  | 'shadow'
  | 'poison'
  | 'vortex'
  | 'spiral'
  | 'burst'
  | 'wing'
  | 'orb'
  | 'gem'
  | 'star'
  | 'sparkles'
  | 'heart'
  | 'drop'
  | 'potionHp'
  | 'potionSp'
  | 'potionAwake'
  | 'flask'
  | 'coin'
  | 'bag'
  | 'chest'
  | 'card'
  | 'book'
  | 'scroll'
  | 'map'
  | 'pin'
  | 'camp'
  | 'crown'
  | 'party'
  | 'chat'
  | 'leaf'
  | 'chart'
  | 'lock'
  | 'check'
  | 'warn'
  | 'close'
  | 'clock'
  | 'flower'
  | 'wheat'
  | 'sun'
  | 'desert'
  | 'volcano'
  | 'bat'
  | 'skull'
  | 'eye'
  | 'horse'
  | 'target'
  | 'clone'
  | 'sanctum'
  | 'meteor'
  | 'arrow'
  | 'hammer'
  | 'music'
  | 'portal';

const ICON_BODY: Record<UiIconName, string> = {
  sword:
    '<path d="M14.5 4.5 19.5 4.5 19.5 9.5 10.5 18.5 5.5 13.5Z" fill="currentColor" fill-opacity=".2"/><path d="M19.5 4.5 9.5 14.5M7 12l5 5M6.2 15.8 4 18l2 2 2.2-2.2"/>',
  swords:
    '<path d="M5 19 15 9M14.5 4.5l5 0 0 5-3 3-5-5Z" fill="currentColor" fill-opacity=".18"/><path d="M19 19 9 9M9.5 4.5l-5 0 0 5 3 3 5-5Z" fill="currentColor" fill-opacity=".12"/><path d="M4.5 16.5l3 3M19.5 16.5l-3 3M4 20l2-2M20 20l-2-2"/>',
  dagger:
    '<path d="M18.5 4.5 15 12l-3-3Z" fill="currentColor" fill-opacity=".24"/><path d="M18.5 4.5 9 14M7.5 11.5l5 5M9 14l-4 4 1.5 1.5 4-4"/>',
  spear:
    '<path d="M19 5 16.5 10.5 13.5 7.5Z" fill="currentColor" fill-opacity=".24"/><path d="M19 5 5 19M12.5 8.5l3 3"/>',
  bow:
    '<path d="M6.5 5c6.5 1 11.5 6 12.5 12.5" fill="none"/><path d="M6.5 5 19 17.5M12.5 11.5l7-7M16.5 4.5h3v3M5 19l4-4" />',
  staff:
    '<circle cx="16.5" cy="7.5" r="3" fill="currentColor" fill-opacity=".22"/><path d="M14.2 9.8 5 19M16.5 3v1.5M21 7.5h-1.5M12 7.5h1.5M16.5 10.5V12"/>',
  shield:
    '<path d="M12 3.5 19 6.2v5.4c0 4.3-2.9 7.8-7 9-4.1-1.2-7-4.7-7-9V6.2Z" fill="currentColor" fill-opacity=".18"/><path d="M12 3.5v17M8.5 10h7"/>',
  shuriken:
    '<path d="M12 3l2.6 6.4L21 12l-6.4 2.6L12 21l-2.6-6.4L3 12l6.4-2.6Z" fill="currentColor" fill-opacity=".2"/><circle cx="12" cy="12" r="2"/>',
  wind:
    '<path d="M4 9h9.5a2.5 2.5 0 1 0-2.4-3.2M4 13h13a2.5 2.5 0 1 1-2.2 3.6M4 17h7.5"/>',
  fire:
    '<path d="M12.2 3.2c1.8 2.9 5.3 5.2 5.3 9.7a5.5 5.5 0 0 1-11 0c0-2.4 1.2-4.6 2.8-6.2.1 1.7 1 2.7 2.1 3 .2-2.2.3-4.6.8-6.5Z" fill="currentColor" fill-opacity=".22"/><path d="M12 18.4c-1.4 0-2.5-1-2.5-2.5 0-1.2.8-2.2 1.8-3.1.8 1 1.8 1.5 2.6 1.7.4.4.6.9.6 1.4 0 1.5-1.1 2.5-2.5 2.5Z"/>',
  water:
    '<path d="M12 3.5c3.5 4.4 6 7.8 6 11a6 6 0 1 1-12 0c0-3.2 2.5-6.6 6-11Z" fill="currentColor" fill-opacity=".22"/><path d="M9.5 14.8a2.8 2.8 0 0 0 2.5 2.4"/>',
  thunder:
    '<path d="M13.2 3 5.5 13h5.7l-1.1 8 8.4-10.5h-5.8Z" fill="currentColor" fill-opacity=".24"/>',
  earth:
    '<path d="M4 18.5 9.5 8l4 6.5 2.8-3.8L20 18.5Z" fill="currentColor" fill-opacity=".22"/><path d="M4 18.5h16"/>',
  snow:
    '<path d="M12 3.5v17M4.6 7.8l14.8 8.4M19.4 7.8 4.6 16.2M10 5.5l2 2 2-2M10 18.5l2-2 2 2M6.2 10.6l.6-2.8-2.7-.8M17.8 13.4l-.6 2.8 2.7.8"/>',
  holy:
    '<path d="M12 3.5v17M7 8.8h10" stroke-width="2.1"/><circle cx="12" cy="8.8" r="2.8" fill="currentColor" fill-opacity=".18"/>',
  shadow:
    '<path d="M18.5 14.5A7.2 7.2 0 1 1 9.5 5.5a5.6 5.6 0 0 0 9 9Z" fill="currentColor" fill-opacity=".24"/>',
  poison:
    '<path d="M10 4h4v3.4l4.4 7.4A3.8 3.8 0 0 1 15.1 20H8.9a3.8 3.8 0 0 1-3.3-5.2L10 7.4Z" fill="currentColor" fill-opacity=".2"/><circle cx="10.5" cy="15.5" r="1"/><circle cx="14" cy="13.5" r=".9"/><path d="M9 4h6"/>',
  vortex:
    '<path d="M12 12c0-2 1.6-3.5 3.5-3.5 3 0 5 2.6 4.5 5.8-.7 4-4.6 6.2-8.8 5.7C6.2 19.3 3.2 14.9 4 9.8 4.7 5.6 8.3 3 12.6 3.2"/>',
  spiral:
    '<path d="M12 12a1.4 1.4 0 1 1 2.8 0c0 2.2-1.9 3.8-4.2 3.8-3.4 0-5.8-2.9-5.8-6.4C4.8 5.4 8.2 3 12.4 3c5 0 8.6 3.9 8.6 9.1 0 5.4-4 9-9.1 8.9"/>',
  burst:
    '<path d="M12 3l2.2 5.2L19.5 6l-2.3 5.2L22 14l-5.6 1.5L17 21l-5-3.2L7 21l.6-5.5L2 14l4.8-2.8L4.5 6l5.3 2.2Z" fill="currentColor" fill-opacity=".18"/>',
  wing:
    '<path d="M4.5 18c4-1 8.5-4.5 13-11.5.8 3.8-.5 8-4.8 10.6C9.5 19 6.8 19.2 4.5 18Z" fill="currentColor" fill-opacity=".22"/><path d="M10.5 15.5c2.2-2.2 4.6-4.8 7-9M7.2 13.8c1.7-1.6 3.6-3.6 5.6-6.2"/>',
  orb:
    '<circle cx="12" cy="12" r="7.5" fill="currentColor" fill-opacity=".18"/><path d="M8.5 9.5a5 5 0 0 1 6-1.2"/><circle cx="12" cy="12" r="2.2" fill="currentColor" fill-opacity=".35"/>',
  gem:
    '<path d="M6.5 4.5h11L21 9.5 12 20 3 9.5Z" fill="currentColor" fill-opacity=".22"/><path d="M3 9.5h18M9 4.5 7.5 9.5 12 20l4.5-10.5L15 4.5"/>',
  star:
    '<path d="M12 3.4l2.6 5.4 5.9.8-4.3 4.2 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.2 5.9-.8Z" fill="currentColor" fill-opacity=".24"/>',
  sparkles:
    '<path d="M11 4l1.5 4.5L17 10l-4.5 1.5L11 16l-1.5-4.5L5 10l4.5-1.5Z" fill="currentColor" fill-opacity=".22"/><path d="M18.5 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7ZM6 3.5l.5 1.5 1.5.5-1.5.5L6 7.5l-.5-1.5L4 5.5l1.5-.5Z"/>',
  heart:
    '<path d="M12 19.5s-7-4.4-7-9.6A4.1 4.1 0 0 1 12 7a4.1 4.1 0 0 1 7 2.9c0 5.2-7 9.6-7 9.6Z" fill="currentColor" fill-opacity=".24"/>',
  drop:
    '<path d="M12 3.5c3.4 4.2 5.8 7.5 5.8 10.6a5.8 5.8 0 1 1-11.6 0c0-3.1 2.4-6.4 5.8-10.6Z" fill="currentColor" fill-opacity=".24"/>',
  potionHp:
    '<path d="M9.5 4h5M10.5 4v4.2L6.2 15a4 4 0 0 0 3.4 6h4.8a4 4 0 0 0 3.4-6l-4.3-6.8V4" fill="currentColor" fill-opacity=".18"/><path d="M7.1 14h9.8" /><circle cx="12" cy="17" r="1.2" fill="currentColor"/>',
  potionSp:
    '<path d="M9.5 4h5M10.5 4v4.2L6.2 15a4 4 0 0 0 3.4 6h4.8a4 4 0 0 0 3.4-6l-4.3-6.8V4" fill="currentColor" fill-opacity=".22"/><path d="M7.4 13.5c1.5 1 3-1 4.6 0s3.1-1 4.6 0"/>',
  potionAwake:
    '<path d="M9.5 4h5M10.5 4v4.2L6.2 15a4 4 0 0 0 3.4 6h4.8a4 4 0 0 0 3.4-6l-4.3-6.8V4" fill="currentColor" fill-opacity=".18"/><path d="M12.5 12l-2.5 4h2.5l-1 3.5 3-4.5H12Z" fill="currentColor"/>',
  flask:
    '<path d="M9 3.5h6M10.5 3.5v5l-4.8 8.3A2.5 2.5 0 0 0 7.9 20.5h8.2a2.5 2.5 0 0 0 2.2-3.7l-4.8-8.3v-5" fill="currentColor" fill-opacity=".16"/><path d="M8.4 14h7.2"/>',
  coin:
    '<circle cx="12" cy="12" r="8" fill="currentColor" fill-opacity=".2"/><circle cx="12" cy="12" r="5"/><path d="M12 9.2v5.6M10.5 11.2h3"/>',
  bag:
    '<path d="M7 9.5a5 5 0 0 1 10 0v.5h1.5a1.5 1.5 0 0 1 1.5 1.5v7A2.5 2.5 0 0 1 17.5 21h-11A2.5 2.5 0 0 1 4 18.5v-7A1.5 1.5 0 0 1 5.5 10H7Z" fill="currentColor" fill-opacity=".18"/><path d="M8.5 10V8a3.5 3.5 0 0 1 7 0v2M9.5 14h5M12 13v2"/>',
  chest:
    '<rect x="3.5" y="9" width="17" height="11" rx="2" fill="currentColor" fill-opacity=".18"/><path d="M3.5 13h17M6.5 9V7.5A3.5 3.5 0 0 1 10 4h4a3.5 3.5 0 0 1 3.5 3.5V9M10.5 13v2.5h3V13"/>',
  card:
    '<rect x="5" y="3.5" width="14" height="17" rx="2.2" fill="currentColor" fill-opacity=".18"/><rect x="7.8" y="6.2" width="8.4" height="6.8" rx="1"/><path d="M8.5 16h7M10 18.2h4"/>',
  book:
    '<path d="M5 4.8A2.2 2.2 0 0 1 7.2 3H19v16H7.2A2.2 2.2 0 0 0 5 21Z" fill="currentColor" fill-opacity=".18"/><path d="M5 4.8V19M5 19a2.2 2.2 0 0 1 2.2-2H19M9 7.5h6.5M9 11h4.5"/>',
  scroll:
    '<path d="M7 4h11a2 2 0 0 1 2 2v11.5a2.5 2.5 0 0 1-2.5 2.5H6.5A2.5 2.5 0 0 1 4 17.5V16h12" fill="currentColor" fill-opacity=".16"/><path d="M7 4a2.5 2.5 0 0 0-2.5 2.5V16M9.5 8h7M9.5 11.5h5"/>',
  map:
    '<path d="M3.5 6.5 9 4l6 2.5L20.5 4v13.5L15 20l-6-2.5-5.5 2.5Z" fill="currentColor" fill-opacity=".16"/><path d="M9 4v13.5M15 6.5V20"/>',
  pin:
    '<path d="M12 21s6.5-5.6 6.5-10.8A6.5 6.5 0 1 0 5.5 10.2C5.5 15.4 12 21 12 21Z" fill="currentColor" fill-opacity=".2"/><circle cx="12" cy="10" r="2.2"/>',
  camp:
    '<path d="M4 19 12 5l8 14Z" fill="currentColor" fill-opacity=".18"/><path d="M12 19v-5.5l-3 5.5M12 13.5l3 5.5M3 19h18M9.5 5 12 2.5 14.5 5"/>',
  crown:
    '<path d="M3.5 17.5 5.2 7l4.5 4.2L12 5l2.3 6.2L18.8 7l1.7 10.5Z" fill="currentColor" fill-opacity=".24"/><path d="M4.5 20h15"/>',
  party:
    '<circle cx="9.2" cy="8.5" r="3" fill="currentColor" fill-opacity=".2"/><path d="M4 19a5.2 5.2 0 0 1 10.4 0"/><circle cx="16.5" cy="9.5" r="2.3"/><path d="M15.4 14.5A4.2 4.2 0 0 1 20 18.7"/>',
  chat:
    '<path d="M5 5.5h14a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-8l-4.5 3v-3H5a2 2 0 0 1-2-2V7.5a2 2 0 0 1 2-2Z" fill="currentColor" fill-opacity=".18"/><path d="M8 10.2h8M8 13.2h5"/>',
  leaf:
    '<path d="M19.5 4.5C11.5 4.5 5.5 8.5 5 17.5c8.8-.5 13.5-5.5 14.5-13Z" fill="currentColor" fill-opacity=".22"/><path d="M4.5 19.5c3.5-4 8-8 12-10.5"/>',
  chart:
    '<path d="M4 20h16"/><rect x="6" y="12" width="3" height="8" rx=".8" fill="currentColor" fill-opacity=".24"/><rect x="10.5" y="7" width="3" height="13" rx=".8" fill="currentColor" fill-opacity=".24"/><rect x="15" y="10" width="3" height="10" rx=".8" fill="currentColor" fill-opacity=".24"/>',
  lock:
    '<rect x="5.5" y="11" width="13" height="9" rx="2" fill="currentColor" fill-opacity=".18"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2.5"/>',
  check:
    '<circle cx="12" cy="12" r="8.5" fill="currentColor" fill-opacity=".16"/><path d="M8.2 12.2l2.6 2.6 5-5.4"/>',
  warn:
    '<path d="M12 4 21 19.5H3Z" fill="currentColor" fill-opacity=".18"/><path d="M12 10v4.2M12 17h.01"/>',
  close:
    '<path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5"/>',
  clock:
    '<circle cx="12" cy="12" r="8.2" fill="currentColor" fill-opacity=".14"/><path d="M12 7.5V12l3.2 2.2"/>',
  flower:
    '<circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M12 4a2.8 2.8 0 0 1 2.2 4.6A2.8 2.8 0 0 1 18.8 11a2.8 2.8 0 0 1-2.2 4.4 2.8 2.8 0 0 1-4.4 2.2 2.8 2.8 0 0 1-4.4-2.2 2.8 2.8 0 0 1-2.2-4.4 2.8 2.8 0 0 1 4.6-2.4A2.8 2.8 0 0 1 12 4Z" fill="currentColor" fill-opacity=".18"/>',
  wheat:
    '<path d="M12 20V5M12 14c-2.8 0-4.8-1.5-5-4 2.6 0 4.6 1.5 5 4ZM12 14c2.8 0 4.8-1.5 5-4-2.6 0-4.6 1.5-5 4ZM12 9.5c-2.2 0-3.8-1.3-4-3.3 2.1 0 3.7 1.3 4 3.3ZM12 9.5c2.2 0 3.8-1.3 4-3.3-2.1 0-3.7 1.3-4 3.3Z" fill="currentColor" fill-opacity=".2"/>',
  sun:
    '<circle cx="12" cy="12" r="4.2" fill="currentColor" fill-opacity=".24"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"/>',
  desert:
    '<path d="M3 18.5c4-4.5 7-4.5 11 0 2.5-2.8 4.8-2.8 7 0Z" fill="currentColor" fill-opacity=".2"/><circle cx="17.5" cy="7" r="2.2" fill="currentColor" fill-opacity=".25"/><path d="M8 14V7M5.8 11c0 1.4.9 2.2 2.2 2.2M10.2 9.5c0 1.2-.9 2-2.2 2"/>',
  volcano:
    '<path d="M3.5 19.5 9.2 9h5.6l5.7 10.5Z" fill="currentColor" fill-opacity=".2"/><path d="M10.5 9l1.5 3 1.5-3M10 6.5c0-1.5 1.2-2.5 2-2.5s2 1 2 2.5"/>',
  bat:
    '<path d="M12 10.5l-2.5-2.2L6.5 9 3 7.5c.8 4 3.2 5.2 5.2 5.2 1.2 1.2 2.5 2.5 3.8 3.3 1.3-.8 2.6-2.1 3.8-3.3 2 0 4.4-1.2 5.2-5.2L17.5 9l-3-.7Z" fill="currentColor" fill-opacity=".22"/>',
  skull:
    '<path d="M12 4a6.5 6.5 0 0 0-6.5 6.5c0 2.3 1.2 4.3 3 5.4V19h7v-3.1c1.8-1.1 3-3.1 3-5.4A6.5 6.5 0 0 0 12 4Z" fill="currentColor" fill-opacity=".18"/><circle cx="9.6" cy="11" r="1.2" fill="currentColor"/><circle cx="14.4" cy="11" r="1.2" fill="currentColor"/><path d="M11 16.5v2.5M13 16.5v2.5"/>',
  eye:
    '<path d="M2.5 12s3.8-6 9.5-6 9.5 6 9.5 6-3.8 6-9.5 6-9.5-6-9.5-6Z" fill="currentColor" fill-opacity=".16"/><circle cx="12" cy="12" r="2.7" fill="currentColor" fill-opacity=".35"/>',
  horse:
    '<path d="M6.5 19.5V11L11 5.5l4 .8 3.5 3.2-2.2 2.5-3.3-.8L15 19.5M8.5 19.5h8" fill="currentColor" fill-opacity=".16"/>',
  target:
    '<circle cx="12" cy="12" r="8" fill="currentColor" fill-opacity=".12"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  clone:
    '<circle cx="9" cy="8.5" r="2.6" fill="currentColor" fill-opacity=".2"/><path d="M4.5 18.5a4.5 4.5 0 0 1 9 0"/><circle cx="15.8" cy="9" r="2.2" fill="currentColor" fill-opacity=".12"/><path d="M13.5 18.5a3.8 3.8 0 0 1 6 0"/>',
  sanctum:
    '<path d="M4 9.5 12 4l8 5.5H4ZM5.5 9.5V18M10 9.5V18M14 9.5V18M18.5 9.5V18M3.5 19.5h17" fill="currentColor" fill-opacity=".16"/>',
  meteor:
    '<circle cx="8.5" cy="15.5" r="4" fill="currentColor" fill-opacity=".24"/><path d="M11.5 12.5 19.5 4.5M9.5 9.5 15 4M14.5 14.5 20 9"/>',
  arrow:
    '<path d="M4.5 19.5 19 5M12.5 5H19v6.5M5.5 15l3.5 3.5"/>',
  hammer:
    '<path d="M11 6.5 16.5 12l2.5-2.5L13.5 4Z" fill="currentColor" fill-opacity=".22"/><path d="M13.5 9.5 5 18"/>',
  music:
    '<path d="M9 17.5V6.5l10-2v11"/><circle cx="7" cy="17.5" r="2.2" fill="currentColor" fill-opacity=".22"/><circle cx="17" cy="15.5" r="2.2" fill="currentColor" fill-opacity=".22"/>',
  portal:
    '<ellipse cx="12" cy="12" rx="6.2" ry="8.5" fill="currentColor" fill-opacity=".18"/><ellipse cx="12" cy="12" rx="2.8" ry="4.6"/><path d="M12 2v1.5M12 20.5V22"/>',
};

const EMOJI_TO_ICON: Record<string, UiIconName> = {
  // Weapons / Combat
  '⚔️': 'sword',
  '⚔': 'sword',
  '🗡️': 'dagger',
  '🗡': 'dagger',
  '🔱': 'spear',
  '🏹': 'bow',
  '🪄': 'staff',
  '🛡️': 'shield',
  '🛡': 'shield',
  '🥷': 'shuriken',
  '🔨': 'hammer',
  '🎯': 'target',
  '💥': 'burst',
  '💢': 'burst',
  '💣': 'burst',
  // Elements / Magic
  '🌬️': 'wind',
  '💨': 'wind',
  '🍃': 'leaf',
  '🔥': 'fire',
  '💧': 'water',
  '🌊': 'water',
  '⚡': 'thunder',
  '🌩️': 'thunder',
  '🌩': 'thunder',
  '⛈️': 'thunder',
  '⛈': 'thunder',
  '🪨': 'earth',
  '❄️': 'snow',
  '❄': 'snow',
  '🌨️': 'snow',
  '🌧️': 'water',
  '✝️': 'holy',
  '✝': 'holy',
  '👼': 'holy',
  '🌑': 'shadow',
  '🕳️': 'shadow',
  '☣️': 'poison',
  '☠️': 'skull',
  '💀': 'skull',
  '👻': 'shadow',
  '🌀': 'vortex',
  '🌪️': 'spiral',
  '🌪': 'spiral',
  '☄️': 'meteor',
  '☄': 'meteor',
  '🌌': 'sparkles',
  '🔮': 'orb',
  '💫': 'sparkles',
  '✨': 'sparkles',
  '🌟': 'star',
  '🌠': 'meteor',
  '★': 'star',
  '✦': 'sparkles',
  '☀': 'sun',
  '☀️': 'sun',
  '☯️': 'orb',
  '☯': 'orb',
  // Gems / Cards / Loot
  '💎': 'gem',
  '💠': 'gem',
  '♦️': 'gem',
  '🔶': 'gem',
  '🔷': 'gem',
  '🟣': 'orb',
  '🪙': 'coin',
  '💰': 'coin',
  '🎁': 'chest',
  '📦': 'chest',
  '🎒': 'bag',
  '🃏': 'card',
  '📖': 'book',
  '📜': 'scroll',
  '🌿': 'leaf',
  '🌳': 'leaf',
  '❤️': 'heart',
  '❤': 'heart',
  '💚': 'heart',
  '💙': 'drop',
  '🩸': 'drop',
  '🧪': 'flask',
  // Places / Biomes / UI
  '🗺️': 'map',
  '🗺': 'map',
  '📍': 'pin',
  '🏕️': 'camp',
  '🏕': 'camp',
  '👑': 'crown',
  '🤝': 'party',
  '👥': 'clone',
  '💬': 'chat',
  '📊': 'chart',
  '🔒': 'lock',
  '✅': 'check',
  '✓': 'check',
  '⚠': 'warn',
  '⚠️': 'warn',
  '⏱️': 'clock',
  '⏱': 'clock',
  '🌸': 'flower',
  '🌾': 'wheat',
  '🏜️': 'desert',
  '🏜': 'desert',
  '🌋': 'volcano',
  '🦇': 'bat',
  '🦅': 'wing',
  '🦉': 'eye',
  '🪶': 'wing',
  '🪽': 'wing',
  '👁️': 'eye',
  '👁': 'eye',
  '🐎': 'horse',
  '🐉': 'fire',
  '🏛️': 'sanctum',
  '🏛': 'sanctum',
  '🍀': 'leaf',
  '🪵': 'earth',
  '🦾': 'shield',
  '👆': 'target',
  '⬜': 'orb',
};

const LEADING_EMOJI_RE = /^[\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\u200D]+\s*/u;

export function iconSvg(name: UiIconName, className = ''): string {
  const body = ICON_BODY[name] ?? ICON_BODY.sparkles;
  const cls = className ? `ui-ico ${className}` : 'ui-ico';
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}

export function resolveIconName(rawIcon: string | null | undefined, fallback: UiIconName = 'sparkles'): UiIconName {
  if (!rawIcon) return fallback;
  const direct = EMOJI_TO_ICON[rawIcon];
  if (direct) return direct;
  const stripped = rawIcon.replace(/\uFE0F/g, '');
  return EMOJI_TO_ICON[stripped] ?? fallback;
}

export function resolveEmojiIcon(rawIcon: string | null | undefined, className = '', fallback: UiIconName = 'sparkles'): string {
  return iconSvg(resolveIconName(rawIcon, fallback), className);
}

export function stripLeadingEmoji(label: string): string {
  return label.replace(LEADING_EMOJI_RE, '').trim();
}
