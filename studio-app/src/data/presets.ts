import {
  AnimationTrack,
  AssetRecord,
  CharacterSpec,
  StudioProject,
} from '../types/studio';
import { DEFAULT_POSE } from '../services/rigMath';
import { DEFAULT_CHARACTER_AUTO_BEHAVIOR } from '../services/libraryBehaviors';

export const STARTER_CHARACTERS: CharacterSpec[] = [];

// Standalone crisp editable vector SVG props, buildings, nature, vehicles, and animals
export const VECTOR_PROP_SVGS = {
  acacia_tree: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 180"><path d="M98 175 L104 98 L82 66 L90 62 L108 86 L112 68 L119 70 L114 96 L138 64 L145 69 L118 106 L124 175 Z" fill="#5D4230" stroke="#2B1D14" stroke-width="2"/><ellipse cx="110" cy="56" rx="88" ry="26" fill="#4E733B" stroke="#24381A" stroke-width="2"/><ellipse cx="82" cy="46" rx="52" ry="18" fill="#638B47"/><ellipse cx="144" cy="48" rx="46" ry="16" fill="#5A8242"/><ellipse cx="112" cy="38" rx="42" ry="14" fill="#78A054"/></svg>`,
  palm_tree: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 220"><path d="M88 214 Q96 140 82 56 L96 54 Q112 140 106 214 Z" fill="#7B5639" stroke="#2D1E13" stroke-width="2"/><path d="M89 56 Q44 38 14 68 Q48 64 89 62 Z" fill="#4B7D3E" stroke="#203819" stroke-width="1.8"/><path d="M90 54 Q52 14 26 26 Q62 34 89 56 Z" fill="#5F944E" stroke="#203819" stroke-width="1.8"/><path d="M91 54 Q122 10 156 26 Q124 36 92 56 Z" fill="#5F944E" stroke="#203819" stroke-width="1.8"/><path d="M92 56 Q138 38 170 72 Q132 64 92 62 Z" fill="#447338" stroke="#203819" stroke-width="1.8"/></svg>`,
  cloud_soft: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 90"><path d="M36 74 H164 A22 22 0 0 0 162 30 A34 34 0 0 0 104 18 A28 28 0 0 0 54 34 A20 20 0 0 0 36 74 Z" fill="#E8ECEF" stroke="#9AA4B0" stroke-width="2"/><path d="M40 66 H162 A18 18 0 0 1 144 74 H54 A16 16 0 0 1 40 66 Z" fill="#CFD7DE" opacity="0.7"/></svg>`,
  traditional_hut: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 180"><path d="M22 86 L100 18 L178 86 Z" fill="#B58E4B" stroke="#443318" stroke-width="2.5"/><path d="M42 86 L100 34 L158 86" fill="none" stroke="#8F6E35" stroke-width="2"/><rect x="44" y="86" width="112" height="84" fill="#D5B692" stroke="#443318" stroke-width="2.5"/><rect x="82" y="114" width="36" height="56" rx="16" ry="16" fill="#4C3322" stroke="#271A11" stroke-width="2"/><rect x="54" y="106" width="18" height="18" fill="#5D7E96" stroke="#271A11" stroke-width="2"/><rect x="128" y="106" width="18" height="18" fill="#5D7E96" stroke="#271A11" stroke-width="2"/></svg>`,
  modern_house: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180"><polygon points="16,80 120,26 224,80" fill="#703E32" stroke="#2C1813" stroke-width="2.5"/><rect x="30" y="80" width="180" height="88" fill="#E3DAC9" stroke="#2C2824" stroke-width="2.5"/><rect x="104" y="112" width="32" height="56" fill="#5D4230" stroke="#2A1D15" stroke-width="2"/><rect x="48" y="98" width="40" height="32" fill="#82B0CC" stroke="#2A2E33" stroke-width="2"/><line x1="68" y1="98" x2="68" y2="130" stroke="#2A2E33" stroke-width="1.5"/><rect x="152" y="98" width="40" height="32" fill="#82B0CC" stroke="#2A2E33" stroke-width="2"/><line x1="172" y1="98" x2="172" y2="130" stroke="#2A2E33" stroke-width="1.5"/></svg>`,
  city_sedan: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><path d="M18 76 L32 54 L76 50 L108 26 L166 26 L198 50 L224 58 L224 84 L18 84 Z" fill="#C44536" stroke="#261A18" stroke-width="2.4"/><path d="M84 50 L110 32 L162 32 L188 50 Z" fill="#9BC3D8" stroke="#261A18" stroke-width="2"/><line x1="132" y1="32" x2="132" y2="82" stroke="#261A18" stroke-width="1.8"/><rect x="206" y="60" width="16" height="8" rx="2" fill="#F2D16B"/><circle cx="62" cy="84" r="20" fill="#2A2D32" stroke="#141518" stroke-width="2.2"/><circle cx="62" cy="84" r="9" fill="#B8BDC4"/><circle cx="182" cy="84" r="20" fill="#2A2D32" stroke="#141518" stroke-width="2.2"/><circle cx="182" cy="84" r="9" fill="#B8BDC4"/></svg>`,
  park_bench: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 100"><rect x="18" y="22" width="144" height="14" rx="2" fill="#9C6B3B" stroke="#302112" stroke-width="2"/><rect x="18" y="42" width="144" height="14" rx="2" fill="#8A5C30" stroke="#302112" stroke-width="2"/><rect x="14" y="60" width="152" height="10" rx="2" fill="#A67545" stroke="#302112" stroke-width="2"/><path d="M30 22 V92 M150 22 V92 M30 78 H150" stroke="#2F3338" stroke-width="6" stroke-linecap="round"/></svg>`,
  street_lamp: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 220"><rect x="34" y="42" width="12" height="168" fill="#32373E" stroke="#17191D" stroke-width="2"/><rect x="26" y="198" width="28" height="14" fill="#272B30" stroke="#17191D" stroke-width="2"/><polygon points="22,42 58,42 52,18 28,18" fill="#F2D879" stroke="#2C2716" stroke-width="2"/><polygon points="18,18 62,18 40,4" fill="#272B30" stroke="#141518" stroke-width="2"/></svg>`,
  savanna_lion: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 150"><path d="M40 84 Q18 76 14 56" fill="none" stroke="#B58038" stroke-width="6" stroke-linecap="round"/><ellipse cx="14" cy="54" rx="8" ry="6" fill="#5D3718"/><ellipse cx="102" cy="84" rx="56" ry="28" fill="#C99242" stroke="#3E2A12" stroke-width="2.2"/><rect x="64" y="96" width="16" height="44" rx="6" fill="#B88337" stroke="#3E2A12" stroke-width="2"/><rect x="86" y="96" width="15" height="44" rx="6" fill="#C99242" stroke="#3E2A12" stroke-width="2"/><rect x="128" y="96" width="15" height="44" rx="6" fill="#B88337" stroke="#3E2A12" stroke-width="2"/><rect x="148" y="96" width="16" height="44" rx="6" fill="#C99242" stroke="#3E2A12" stroke-width="2"/><circle cx="158" cy="60" r="32" fill="#6E411C" stroke="#2B190B" stroke-width="2.2"/><circle cx="164" cy="60" r="21" fill="#D49E4C" stroke="#3E2A12" stroke-width="2"/><circle cx="171" cy="56" r="2.8" fill="#1C1410"/><polygon points="178,62 184,60 182,66" fill="#3A2315"/></svg>`,
  acoustic_guitar: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 200"><rect x="52" y="16" width="16" height="78" fill="#4E3524" stroke="#1E140E" stroke-width="2"/><rect x="46" y="8" width="28" height="18" rx="3" fill="#3B2618" stroke="#1E140E" stroke-width="2"/><ellipse cx="60" cy="108" rx="28" ry="26" fill="#C48746" stroke="#3E2610" stroke-width="2.2"/><ellipse cx="60" cy="152" rx="38" ry="34" fill="#C48746" stroke="#3E2610" stroke-width="2.2"/><circle cx="60" cy="118" r="11" fill="#2A1B10"/><rect x="44" y="148" width="32" height="7" rx="2" fill="#2A1B10"/><line x1="57" y1="22" x2="57" y2="148" stroke="#E8DFCE" stroke-width="1"/><line x1="63" y1="22" x2="63" y2="148" stroke="#E8DFCE" stroke-width="1"/></svg>`,
  microphone_stand: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 180"><ellipse cx="40" cy="166" rx="26" ry="8" fill="#2C3036" stroke="#15171A" stroke-width="2"/><rect x="37" y="48" width="6" height="118" fill="#474E57" stroke="#15171A" stroke-width="1.5"/><rect x="30" y="34" width="20" height="24" rx="4" fill="#2E3238" stroke="#15171A" stroke-width="2"/><ellipse cx="40" cy="24" rx="13" ry="16" fill="#8C949E" stroke="#1F2227" stroke-width="2"/></svg>`,
  planet_ringed: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 140"><ellipse cx="110" cy="72" rx="92" ry="22" fill="none" stroke="#D6B64C" stroke-width="9" transform="rotate(-14 110 72)" opacity="0.65"/><circle cx="110" cy="70" r="44" fill="#5D7D9A" stroke="#1E2C3A" stroke-width="2.5"/><path d="M68 62 Q110 50 152 62 M68 78 Q110 66 152 78" fill="none" stroke="#8FB0CC" stroke-width="6" opacity="0.6"/><path d="M22 86 A92 22 -14 0 0 198 56" fill="none" stroke="#E5C965" stroke-width="6" opacity="0.8"/></svg>`,
};

export const INITIAL_ASSETS: AssetRecord[] = [
  // Smart Hairstyles
  { id: 'hair_afro_puffs', name: 'Curly Afro Puffs', category: 'hair', subcategory: 'Afro & Natural', kind: 'smart_component', source: 'Original Vector', license: 'Studio Master', tags: ['hair', 'afro', 'puffs', 'natural'], favorite: true, collections: ['Hairstyles'], dimensions: { width: 120, height: 90 }, rigReady: true, views: ['front', 'three_quarter', 'side', 'back', 'top'], fileFormat: 'Smart SVG', hairStyleId: 'afro_puffs', autoConvertEnabled: true, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'hair_locs', name: 'Styled Locs', category: 'hair', subcategory: 'Locs & Braids', kind: 'smart_component', source: 'Original Vector', license: 'Studio Master', tags: ['hair', 'locs', 'dreadlocks'], favorite: false, collections: ['Hairstyles'], dimensions: { width: 110, height: 120 }, rigReady: true, views: ['front', 'three_quarter', 'side', 'back', 'top'], fileFormat: 'Smart SVG', hairStyleId: 'locs', autoConvertEnabled: true, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'hair_braids', name: 'Long Braids', category: 'hair', subcategory: 'Locs & Braids', kind: 'smart_component', source: 'Original Vector', license: 'Studio Master', tags: ['hair', 'braids', 'cornrows'], favorite: true, collections: ['Hairstyles'], dimensions: { width: 100, height: 135 }, rigReady: true, views: ['front', 'three_quarter', 'side', 'back', 'top'], fileFormat: 'Smart SVG', hairStyleId: 'braids', autoConvertEnabled: true, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'hair_fade', name: 'Tapered Fade', category: 'hair', subcategory: 'Short Cuts', kind: 'smart_component', source: 'Original Vector', license: 'Studio Master', tags: ['hair', 'fade', 'short'], favorite: false, collections: ['Hairstyles'], dimensions: { width: 80, height: 60 }, rigReady: true, views: ['front', 'three_quarter', 'side', 'back', 'top'], fileFormat: 'Smart SVG', hairStyleId: 'fade', autoConvertEnabled: true, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'hair_afro', name: 'Full Round Afro', category: 'hair', subcategory: 'Afro & Natural', kind: 'smart_component', source: 'Original Vector', license: 'Studio Master', tags: ['hair', 'afro', 'natural'], favorite: false, collections: ['Hairstyles'], dimensions: { width: 120, height: 110 }, rigReady: true, views: ['front', 'three_quarter', 'side', 'back', 'top'], fileFormat: 'Smart SVG', hairStyleId: 'afro', autoConvertEnabled: true, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'hair_wavy_long', name: 'Flowing Wavy Long', category: 'hair', subcategory: 'Long Hair', kind: 'smart_component', source: 'Original Vector', license: 'Studio Master', tags: ['hair', 'wavy', 'long'], favorite: false, collections: ['Hairstyles'], dimensions: { width: 115, height: 145 }, rigReady: true, views: ['front', 'three_quarter', 'side', 'back', 'top'], fileFormat: 'Smart SVG', hairStyleId: 'wavy_long', autoConvertEnabled: true, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'hair_bun', name: 'High Top Bun', category: 'hair', subcategory: 'Updos', kind: 'smart_component', source: 'Original Vector', license: 'Studio Master', tags: ['hair', 'bun', 'updo'], favorite: false, collections: ['Hairstyles'], dimensions: { width: 90, height: 95 }, rigReady: true, views: ['front', 'three_quarter', 'side', 'back', 'top'], fileFormat: 'Smart SVG', hairStyleId: 'bun', autoConvertEnabled: true, createdAt: '2026-12-24T00:00:00.000Z' },
  // Smart Clothing & Accessories
  { id: 'cloth_hoodie', name: 'Oversized Hoodie', category: 'clothing', subcategory: 'Casual', kind: 'smart_component', source: 'Original Vector', license: 'Studio Master', tags: ['clothing', 'hoodie', 'smart-fit'], favorite: false, collections: ['Wardrobe'], dimensions: { width: 120, height: 110 }, rigReady: true, views: ['front', 'three_quarter', 'side', 'back', 'top'], fileFormat: 'Smart SVG', topStyleId: 'hoodie', autoConvertEnabled: true, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'cloth_chitenge', name: 'Chitenge Wrap Dress', category: 'clothing', subcategory: 'Traditional African', kind: 'smart_component', source: 'Original Vector', license: 'Studio Master', tags: ['clothing', 'chitenge', 'ankara', 'zambia', 'traditional'], favorite: true, collections: ['Wardrobe', 'African Heritage'], dimensions: { width: 130, height: 210 }, rigReady: true, views: ['front', 'three_quarter', 'side', 'back', 'top'], fileFormat: 'Smart SVG', topStyleId: 'chitenge_dress', autoConvertEnabled: true, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'cloth_blazer', name: 'Tailored Studio Blazer', category: 'clothing', subcategory: 'Formal & Office', kind: 'smart_component', source: 'Original Vector', license: 'Studio Master', tags: ['clothing', 'blazer', 'suit', 'formal'], favorite: false, collections: ['Wardrobe'], dimensions: { width: 120, height: 110 }, rigReady: true, views: ['front', 'three_quarter', 'side', 'back', 'top'], fileFormat: 'Smart SVG', topStyleId: 'blazer', autoConvertEnabled: true, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'cloth_blouse', name: 'Artisan Off-Shoulder Blouse', category: 'clothing', subcategory: 'Storybook', kind: 'smart_component', source: 'Original Vector', license: 'Studio Master', tags: ['clothing', 'blouse', 'casual'], favorite: false, collections: ['Wardrobe'], dimensions: { width: 115, height: 95 }, rigReady: true, views: ['front', 'three_quarter', 'side', 'back', 'top'], fileFormat: 'Smart SVG', topStyleId: 'blouse', autoConvertEnabled: true, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'acc_glasses', name: 'Classic Round Glasses', category: 'props', subcategory: 'Accessories', kind: 'smart_component', source: 'Original Vector', license: 'Studio Master', tags: ['accessory', 'glasses', 'anchor-head'], favorite: false, collections: ['Accessories'], dimensions: { width: 64, height: 24 }, rigReady: true, views: ['front', 'three_quarter', 'side', 'back', 'top'], fileFormat: 'Smart SVG', accessoryId: 'glasses', autoConvertEnabled: true, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'acc_earrings', name: 'Gold Hoop Earrings', category: 'props', subcategory: 'Accessories', kind: 'smart_component', source: 'Original Vector', license: 'Studio Master', tags: ['accessory', 'earrings', 'anchor-ear'], favorite: true, collections: ['Accessories'], dimensions: { width: 22, height: 22 }, rigReady: true, views: ['front', 'three_quarter', 'side', 'back', 'top'], fileFormat: 'Smart SVG', accessoryId: 'earrings_hoop', autoConvertEnabled: true, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'acc_backpack', name: 'Explorer Backpack', category: 'props', subcategory: 'Accessories', kind: 'smart_component', source: 'Original Vector', license: 'Studio Master', tags: ['accessory', 'backpack', 'anchor-chest'], favorite: false, collections: ['Accessories'], dimensions: { width: 70, height: 80 }, rigReady: true, views: ['front', 'three_quarter', 'side', 'back', 'top'], fileFormat: 'Smart SVG', accessoryId: 'backpack', autoConvertEnabled: true, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'acc_cap', name: 'Studio Baseball Cap', category: 'props', subcategory: 'Accessories', kind: 'smart_component', source: 'Original Vector', license: 'Studio Master', tags: ['accessory', 'cap', 'hat'], favorite: false, collections: ['Accessories'], dimensions: { width: 76, height: 42 }, rigReady: true, views: ['front', 'three_quarter', 'side', 'back', 'top'], fileFormat: 'Smart SVG', accessoryId: 'cap', autoConvertEnabled: true, createdAt: '2026-12-24T00:00:00.000Z' },
  // Standalone Editable Vector Environment, Building, Vehicle, Animal, Prop Assets
  { id: 'vec_acacia', name: 'Savanna Acacia Tree', category: 'environments', subcategory: 'Nature & Trees', kind: 'vector_master', source: 'Original Vector', license: 'Studio Master', tags: ['tree', 'acacia', 'africa', 'savanna', 'nature'], favorite: true, collections: ['African Environments'], dimensions: { width: 220, height: 180 }, rigReady: false, views: ['front'], fileFormat: 'SVG', svgContent: VECTOR_PROP_SVGS.acacia_tree, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'vec_palm', name: 'Tropical Palm Tree', category: 'environments', subcategory: 'Nature & Trees', kind: 'vector_master', source: 'Original Vector', license: 'Studio Master', tags: ['tree', 'palm', 'nature', 'beach'], favorite: false, collections: ['Nature'], dimensions: { width: 180, height: 220 }, rigReady: false, views: ['front'], fileFormat: 'SVG', svgContent: VECTOR_PROP_SVGS.palm_tree, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'vec_cloud', name: 'Layered Cumulus Cloud', category: 'environments', subcategory: 'Skies & Weather', kind: 'vector_master', source: 'Original Vector', license: 'Studio Master', tags: ['cloud', 'sky', 'weather'], favorite: false, collections: ['Nature'], dimensions: { width: 200, height: 90 }, rigReady: false, views: ['front'], fileFormat: 'SVG', svgContent: VECTOR_PROP_SVGS.cloud_soft, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'vec_hut', name: 'Traditional Thatch Hut', category: 'buildings', subcategory: 'African Villages', kind: 'vector_master', source: 'Original Vector', license: 'Studio Master', tags: ['building', 'village', 'hut', 'africa', 'zambia'], favorite: true, collections: ['African Environments'], dimensions: { width: 200, height: 180 }, rigReady: false, views: ['front'], fileFormat: 'SVG', svgContent: VECTOR_PROP_SVGS.traditional_hut, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'vec_house', name: 'Modern Family House', category: 'buildings', subcategory: 'Residential', kind: 'vector_master', source: 'Original Vector', license: 'Studio Master', tags: ['building', 'house', 'modern', 'suburb'], favorite: false, collections: ['Architecture'], dimensions: { width: 240, height: 180 }, rigReady: false, views: ['front'], fileFormat: 'SVG', svgContent: VECTOR_PROP_SVGS.modern_house, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'vec_sedan', name: 'City Sedan Vehicle', category: 'vehicles', subcategory: 'Road Transport', kind: 'vector_master', source: 'Original Vector', license: 'Studio Master', tags: ['car', 'vehicle', 'sedan', 'transport'], favorite: false, collections: ['Transport'], dimensions: { width: 240, height: 120 }, rigReady: false, views: ['side'], fileFormat: 'SVG', svgContent: VECTOR_PROP_SVGS.city_sedan, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'vec_bench', name: 'Wooden Park Bench', category: 'props', subcategory: 'Street Furniture', kind: 'vector_master', source: 'Original Vector', license: 'Studio Master', tags: ['bench', 'park', 'furniture', 'prop'], favorite: false, collections: ['Props'], dimensions: { width: 180, height: 100 }, rigReady: false, views: ['front'], fileFormat: 'SVG', svgContent: VECTOR_PROP_SVGS.park_bench, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'vec_lamp', name: 'Street Lamp Post', category: 'props', subcategory: 'Lighting', kind: 'vector_master', source: 'Original Vector', license: 'Studio Master', tags: ['lamp', 'light', 'street'], favorite: false, collections: ['Props'], dimensions: { width: 80, height: 220 }, rigReady: false, views: ['front'], fileFormat: 'SVG', svgContent: VECTOR_PROP_SVGS.street_lamp, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'vec_lion', name: 'Savanna Lion (Side Profile)', category: 'animals', subcategory: 'African Wildlife', kind: 'vector_master', source: 'Original Vector', license: 'Studio Master', tags: ['animal', 'lion', 'africa', 'wildlife'], favorite: true, collections: ['Animals'], dimensions: { width: 220, height: 150 }, rigReady: false, views: ['side'], fileFormat: 'SVG', svgContent: VECTOR_PROP_SVGS.savanna_lion, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'vec_guitar', name: 'Acoustic Guitar', category: 'props', subcategory: 'Music & Stage', kind: 'vector_master', source: 'Original Vector', license: 'Studio Master', tags: ['music', 'guitar', 'instrument', 'prop'], favorite: false, collections: ['Music Studio'], dimensions: { width: 120, height: 200 }, rigReady: false, views: ['front'], fileFormat: 'SVG', svgContent: VECTOR_PROP_SVGS.acoustic_guitar, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'vec_mic', name: 'Studio Microphone Stand', category: 'props', subcategory: 'Music & Stage', kind: 'vector_master', source: 'Original Vector', license: 'Studio Master', tags: ['music', 'microphone', 'stage'], favorite: false, collections: ['Music Studio'], dimensions: { width: 80, height: 180 }, rigReady: false, views: ['front'], fileFormat: 'SVG', svgContent: VECTOR_PROP_SVGS.microphone_stand, createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'vec_planet', name: 'Ringed Exoplanet', category: 'environments', subcategory: 'Space & Galaxy', kind: 'vector_master', source: 'Original Vector', license: 'Studio Master', tags: ['space', 'planet', 'galaxy', 'scifi'], favorite: false, collections: ['Space & Sci-Fi'], dimensions: { width: 220, height: 140 }, rigReady: false, views: ['front'], fileFormat: 'SVG', svgContent: VECTOR_PROP_SVGS.planet_ringed, createdAt: '2026-12-24T00:00:00.000Z' },
  // Particle VFX Presets
  { id: 'vfx_rain', name: 'Cinema Rain Storm', category: 'vfx', subcategory: 'Weather', kind: 'vfx_preset', source: 'Particle Engine', license: 'Studio Master', tags: ['vfx', 'rain', 'weather', 'particles'], favorite: false, collections: ['VFX'], dimensions: { width: 1280, height: 720 }, rigReady: false, views: ['front'], fileFormat: 'Particle Preset', vfxType: 'rain', createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'vfx_snow', name: 'Drifting Snowfall', category: 'vfx', subcategory: 'Weather', kind: 'vfx_preset', source: 'Particle Engine', license: 'Studio Master', tags: ['vfx', 'snow', 'winter'], favorite: false, collections: ['VFX'], dimensions: { width: 1280, height: 720 }, rigReady: false, views: ['front'], fileFormat: 'Particle Preset', vfxType: 'snow', createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'vfx_sparks', name: 'Golden Forge Sparks', category: 'vfx', subcategory: 'Action & FX', kind: 'vfx_preset', source: 'Particle Engine', license: 'Studio Master', tags: ['vfx', 'sparks', 'fire', 'action'], favorite: false, collections: ['VFX'], dimensions: { width: 1280, height: 720 }, rigReady: false, views: ['front'], fileFormat: 'Particle Preset', vfxType: 'sparks', createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'vfx_magic', name: 'Magic Ember Aura', category: 'vfx', subcategory: 'Fantasy FX', kind: 'vfx_preset', source: 'Particle Engine', license: 'Studio Master', tags: ['vfx', 'magic', 'fantasy', 'particles'], favorite: true, collections: ['VFX'], dimensions: { width: 1280, height: 720 }, rigReady: false, views: ['front'], fileFormat: 'Particle Preset', vfxType: 'magic', createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'vfx_fire', name: 'Campfire & Embers', category: 'vfx', subcategory: 'Action & FX', kind: 'vfx_preset', source: 'Particle Engine', license: 'Studio Master', tags: ['vfx', 'fire', 'flame', 'ember'], favorite: false, collections: ['VFX'], dimensions: { width: 1280, height: 720 }, rigReady: false, views: ['front'], fileFormat: 'Particle Preset', vfxType: 'fire', createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'vfx_explosion', name: 'Comic Blast Explosion', category: 'vfx', subcategory: 'Action & FX', kind: 'vfx_preset', source: 'Particle Engine', license: 'Studio Master', tags: ['vfx', 'explosion', 'blast', 'action'], favorite: false, collections: ['VFX'], dimensions: { width: 1280, height: 720 }, rigReady: false, views: ['front'], fileFormat: 'Particle Preset', vfxType: 'explosion', createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'vfx_wind', name: 'Gusting Wind Streaks', category: 'vfx', subcategory: 'Weather', kind: 'vfx_preset', source: 'Particle Engine', license: 'Studio Master', tags: ['vfx', 'wind', 'weather', 'gust'], favorite: false, collections: ['VFX'], dimensions: { width: 1280, height: 720 }, rigReady: false, views: ['front'], fileFormat: 'Particle Preset', vfxType: 'wind', createdAt: '2026-12-24T00:00:00.000Z' },
  { id: 'vfx_leaves', name: 'Windblown Leaves', category: 'vfx', subcategory: 'Nature FX', kind: 'vfx_preset', source: 'Particle Engine', license: 'Studio Master', tags: ['vfx', 'leaves', 'wind', 'nature'], favorite: false, collections: ['VFX'], dimensions: { width: 1280, height: 720 }, rigReady: false, views: ['front'], fileFormat: 'Particle Preset', vfxType: 'leaves', createdAt: '2026-12-24T00:00:00.000Z' },
  // User-Supplied Visual Reference Sheets (honestly labeled as Reference Boards, NOT editable cutout rigs!)
  {
    id: 'ref_clara',
    name: 'Clara Character Sheet (Reference)',
    category: 'references',
    subcategory: 'Character Sheets',
    kind: 'reference_sheet',
    source: 'User Supplied (Clara_01_4c6ec408.jpg)',
    license: 'User Reference Board',
    tags: ['reference', 'turnaround', 'expressions', 'child', 'clara'],
    favorite: true,
    collections: ['Reference Boards'],
    dimensions: { width: 1280, height: 960 },
    rigReady: false,
    views: ['front', 'three_quarter', 'side', 'back'],
    fileFormat: 'JPG Reference',
    thumbnailUrl: '/assets/aistudio/Clara_01_4c6ec408.jpg',
    notes: 'Visual reference sheet only — not an auto-rigged vector cutout. Use Vector Reconstruction to trace editable vector paths.',
    createdAt: '2026-12-24T00:00:00.000Z',
  },
  {
    id: 'ref_cool_guy',
    name: 'Cool Guy Turnaround (Reference)',
    category: 'references',
    subcategory: 'Character Sheets',
    kind: 'reference_sheet',
    source: 'User Supplied (cool_guy_0bc36bde.jpg)',
    license: 'User Reference Board',
    tags: ['reference', 'turnaround', 'adult', 'side', 'front', 'back'],
    favorite: true,
    collections: ['Reference Boards'],
    dimensions: { width: 1280, height: 800 },
    rigReady: false,
    views: ['front', 'side', 'back'],
    fileFormat: 'JPG Reference',
    thumbnailUrl: '/assets/aistudio/cool_guy_0bc36bde.jpg',
    notes: 'Visual reference sheet only — not an auto-rigged vector cutout.',
    createdAt: '2026-12-24T00:00:00.000Z',
  },
  {
    id: 'ref_lucia',
    name: 'Lucia Rigging Sheet (Reference)',
    category: 'references',
    subcategory: 'Character Sheets',
    kind: 'reference_sheet',
    source: 'User Supplied (Lucia_24a00bf2.jpg)',
    license: 'User Reference Board',
    tags: ['reference', 'lucia', 'parts', 'expressions', 'lip-sync', 'sprites'],
    favorite: false,
    collections: ['Reference Boards'],
    dimensions: { width: 1280, height: 850 },
    rigReady: false,
    views: ['front', 'three_quarter', 'side', 'back'],
    fileFormat: 'JPG Reference',
    thumbnailUrl: '/assets/aistudio/Lucia_24a00bf2.jpg',
    notes: 'Visual reference sheet illustrating separated part layout, lip-sync mouths, and animation sprite cycles.',
    createdAt: '2026-12-24T00:00:00.000Z',
  },
  {
    id: 'ref_town_girl',
    name: 'Town Girl Modular Wardrobe (Reference)',
    category: 'references',
    subcategory: 'Wardrobe Atlases',
    kind: 'reference_sheet',
    source: 'User Supplied (Town_Girl_1b008d4e.jpg)',
    license: 'User Reference Board',
    tags: ['reference', 'wardrobe', 'mouths', 'hands', 'glasses', 'hats'],
    favorite: false,
    collections: ['Reference Boards'],
    dimensions: { width: 1280, height: 720 },
    rigReady: false,
    views: ['front'],
    fileFormat: 'JPG Reference',
    thumbnailUrl: '/assets/aistudio/Town_Girl_1b008d4e.jpg',
    notes: 'Visual reference sheet for modular garments, hairstyles, hand poses, and viseme shapes.',
    createdAt: '2026-12-24T00:00:00.000Z',
  },
  {
    id: 'ref_asset_library_poster',
    name: 'Asset Library Direction Board',
    category: 'references',
    subcategory: 'Contact Sheets',
    kind: 'reference_sheet',
    source: 'User Supplied (Royalty_2D_Studio_Asset_Library_08f8dec5.png)',
    license: 'User Reference Board',
    tags: ['reference', 'atlas', 'contact-sheet', 'environments', 'animals'],
    favorite: false,
    collections: ['Reference Boards'],
    dimensions: { width: 1400, height: 900 },
    rigReady: false,
    views: ['front', 'side', 'back'],
    fileFormat: 'PNG Contact Sheet',
    thumbnailUrl: '/assets/aistudio/Royalty_2D_Studio_Asset_Library_08f8dec5.png',
    notes: 'Visual direction poster only — contact sheet thumbnails are not editable production assets.',
    createdAt: '2026-12-24T00:00:00.000Z',
  },
  {
    id: 'ref_three_view_atlas',
    name: 'Production Asset Three-View Atlas',
    category: 'references',
    subcategory: 'Contact Sheets',
    kind: 'reference_sheet',
    source: 'User Supplied (ROYALTY_2D_STUDIO_ALL_ASSETS_THREE_VIEW_REFERENCE_eb0b04c6.jpg)',
    license: 'User Reference Board',
    tags: ['reference', 'atlas', '230-images', 'contact-sheet'],
    favorite: false,
    collections: ['Reference Boards'],
    dimensions: { width: 1200, height: 2200 },
    rigReady: false,
    views: ['front', 'side', 'back'],
    fileFormat: 'JPG Contact Sheet',
    thumbnailUrl: '/assets/aistudio/ROYALTY_2D_STUDIO_ALL_ASSETS_THREE_VIEW_REFERENCE_eb0b04c6.jpg',
    notes: 'Reference contact sheet of style inspiration thumbnails.',
    createdAt: '2026-12-24T00:00:00.000Z',
  },
  {
    id: 'ref_ui_1',
    name: 'Studio Workspace Reference A',
    category: 'references',
    subcategory: 'Interface Guides',
    kind: 'reference_sheet',
    source: 'User Supplied (2D_ROYALTY_STUDIO_204caff0.jpg)',
    license: 'User Reference Board',
    tags: ['reference', 'ui', 'node-graph', 'timeline'],
    favorite: false,
    collections: ['Reference Boards'],
    dimensions: { width: 1280, height: 720 },
    rigReady: false,
    views: ['front'],
    fileFormat: 'JPG Reference',
    thumbnailUrl: '/assets/aistudio/2D_ROYALTY_STUDIO_204caff0.jpg',
    notes: 'Layout reference for single-window Maya-style studio docking.',
    createdAt: '2026-12-24T00:00:00.000Z',
  },
  {
    id: 'ref_ui_2',
    name: 'Studio Workspace Reference B',
    category: 'references',
    subcategory: 'Interface Guides',
    kind: 'reference_sheet',
    source: 'User Supplied (2D_ROYALTY_STUDIO2_50e6c537.jpg)',
    license: 'User Reference Board',
    tags: ['reference', 'ui', 'rigging', 'harmony'],
    favorite: false,
    collections: ['Reference Boards'],
    dimensions: { width: 1280, height: 720 },
    rigReady: false,
    views: ['front'],
    fileFormat: 'JPG Reference',
    thumbnailUrl: '/assets/aistudio/2D_ROYALTY_STUDIO2_50e6c537.jpg',
    notes: 'Layout reference for character rig viewport + coordinates inspector + node view.',
    createdAt: '2026-12-24T00:00:00.000Z',
  },
];

export interface MotionPresetDef {
  id: string;
  name: string;
  description: string;
  endFrame: number;
  tracks: AnimationTrack[];
}

export const MOTION_PRESETS: MotionPresetDef[] = [
  {
    id: 'idle',
    name: 'Idle Breathe',
    description: 'Subtle breathing torso, gentle head tilt, natural eye blink.',
    endFrame: 48,
    tracks: [
      {
        id: 'trk_rootY', name: 'Root Y (Bounce)', targetType: 'bone', targetKey: 'rootY', visible: true, locked: false, color: '#D6B64C',
        keyframes: [
          { id: 'k1', frame: 1, easing: 'easeInOut', value: 0 },
          { id: 'k2', frame: 24, easing: 'easeInOut', value: -5 },
          { id: 'k3', frame: 48, easing: 'easeInOut', value: 0 },
        ],
      },
      {
        id: 'trk_headRot', name: 'Head Rotation', targetType: 'bone', targetKey: 'headRot', visible: true, locked: false, color: '#E5C965',
        keyframes: [
          { id: 'k4', frame: 1, easing: 'easeInOut', value: -2 },
          { id: 'k5', frame: 24, easing: 'easeInOut', value: 3 },
          { id: 'k6', frame: 48, easing: 'easeInOut', value: -2 },
        ],
      },
      {
        id: 'trk_shL', name: 'Left Arm Swing', targetType: 'bone', targetKey: 'shoulderLRot', visible: true, locked: false, color: '#5FA8D3',
        keyframes: [
          { id: 'k7', frame: 1, easing: 'easeInOut', value: 8 },
          { id: 'k8', frame: 24, easing: 'easeInOut', value: 14 },
          { id: 'k9', frame: 48, easing: 'easeInOut', value: 8 },
        ],
      },
      {
        id: 'trk_shR', name: 'Right Arm Swing', targetType: 'bone', targetKey: 'shoulderRRot', visible: true, locked: false, color: '#E07A5F',
        keyframes: [
          { id: 'k10', frame: 1, easing: 'easeInOut', value: -8 },
          { id: 'k11', frame: 24, easing: 'easeInOut', value: -14 },
          { id: 'k12', frame: 48, easing: 'easeInOut', value: -8 },
        ],
      },
      {
        id: 'trk_blink', name: 'Eye Blink', targetType: 'morph', targetKey: 'blink', visible: true, locked: false, color: '#9AC2C9',
        keyframes: [
          { id: 'k13', frame: 1, easing: 'step', value: 0 },
          { id: 'k14', frame: 19, easing: 'easeIn', value: 0 },
          { id: 'k15', frame: 21, easing: 'easeOut', value: 1 },
          { id: 'k16', frame: 24, easing: 'step', value: 0 },
          { id: 'k17', frame: 48, easing: 'step', value: 0 },
        ],
      },
    ],
  },
  {
    id: 'wave',
    name: 'Friendly Wave',
    description: 'Right arm raised waving with cheerful head tilt and blink.',
    endFrame: 48,
    tracks: [
      {
        id: 'trk_shR', name: 'Right Upper Arm', targetType: 'bone', targetKey: 'shoulderRRot', visible: true, locked: false, color: '#E07A5F',
        keyframes: [
          { id: 'w1', frame: 1, easing: 'easeOut', value: -12 },
          { id: 'w2', frame: 10, easing: 'easeInOut', value: -128 },
          { id: 'w3', frame: 38, easing: 'easeInOut', value: -128 },
          { id: 'w4', frame: 48, easing: 'easeIn', value: -12 },
        ],
      },
      {
        id: 'trk_elR', name: 'Right Forearm', targetType: 'bone', targetKey: 'elbowRRot', visible: true, locked: false, color: '#F09D85',
        keyframes: [
          { id: 'w5', frame: 1, easing: 'linear', value: -10 },
          { id: 'w6', frame: 12, easing: 'easeInOut', value: -35 },
          { id: 'w7', frame: 18, easing: 'easeInOut', value: 28 },
          { id: 'w8', frame: 24, easing: 'easeInOut', value: -35 },
          { id: 'w9', frame: 30, easing: 'easeInOut', value: 28 },
          { id: 'w10', frame: 36, easing: 'easeInOut', value: -28 },
          { id: 'w11', frame: 48, easing: 'easeIn', value: -10 },
        ],
      },
      {
        id: 'trk_headRot', name: 'Head Rotation', targetType: 'bone', targetKey: 'headRot', visible: true, locked: false, color: '#E5C965',
        keyframes: [
          { id: 'w12', frame: 1, easing: 'easeOut', value: 0 },
          { id: 'w13', frame: 12, easing: 'easeInOut', value: 7 },
          { id: 'w14', frame: 36, easing: 'easeInOut', value: 7 },
          { id: 'w15', frame: 48, easing: 'easeIn', value: 0 },
        ],
      },
      {
        id: 'trk_smile', name: 'Smile Morph', targetType: 'morph', targetKey: 'smile', visible: true, locked: false, color: '#D6B64C',
        keyframes: [
          { id: 'w16', frame: 1, easing: 'easeOut', value: 0.3 },
          { id: 'w17', frame: 12, easing: 'easeInOut', value: 0.9 },
          { id: 'w18', frame: 38, easing: 'easeInOut', value: 0.85 },
          { id: 'w19', frame: 48, easing: 'easeIn', value: 0.3 },
        ],
      },
    ],
  },
  {
    id: 'walk',
    name: 'Walk Cycle',
    description: 'Looping 24-frame walk cycle with opposite arm/leg swing and bounce.',
    endFrame: 24,
    tracks: [
      {
        id: 'trk_rootY', name: 'Root Y (Bounce)', targetType: 'bone', targetKey: 'rootY', visible: true, locked: false, color: '#D6B64C',
        keyframes: [
          { id: 'wk1', frame: 1, easing: 'easeInOut', value: 0 },
          { id: 'wk2', frame: 6, easing: 'easeInOut', value: -10 },
          { id: 'wk3', frame: 12, easing: 'easeInOut', value: 0 },
          { id: 'wk4', frame: 18, easing: 'easeInOut', value: -10 },
          { id: 'wk5', frame: 24, easing: 'easeInOut', value: 0 },
        ],
      },
      {
        id: 'trk_hipL', name: 'Left Thigh', targetType: 'bone', targetKey: 'hipLRot', visible: true, locked: false, color: '#81B29A',
        keyframes: [
          { id: 'wk6', frame: 1, easing: 'easeInOut', value: 28 },
          { id: 'wk7', frame: 12, easing: 'easeInOut', value: -28 },
          { id: 'wk8', frame: 24, easing: 'easeInOut', value: 28 },
        ],
      },
      {
        id: 'trk_hipR', name: 'Right Thigh', targetType: 'bone', targetKey: 'hipRRot', visible: true, locked: false, color: '#C59FC9',
        keyframes: [
          { id: 'wk9', frame: 1, easing: 'easeInOut', value: -28 },
          { id: 'wk10', frame: 12, easing: 'easeInOut', value: 28 },
          { id: 'wk11', frame: 24, easing: 'easeInOut', value: -28 },
        ],
      },
      {
        id: 'trk_knL', name: 'Left Shin', targetType: 'bone', targetKey: 'kneeLRot', visible: true, locked: false, color: '#A3CCB8',
        keyframes: [
          { id: 'wk12', frame: 1, easing: 'easeInOut', value: -8 },
          { id: 'wk13', frame: 6, easing: 'easeInOut', value: -34 },
          { id: 'wk14', frame: 12, easing: 'easeInOut', value: 0 },
          { id: 'wk15', frame: 24, easing: 'easeInOut', value: -8 },
        ],
      },
      {
        id: 'trk_knR', name: 'Right Shin', targetType: 'bone', targetKey: 'kneeRRot', visible: true, locked: false, color: '#DAC0DD',
        keyframes: [
          { id: 'wk16', frame: 1, easing: 'easeInOut', value: 0 },
          { id: 'wk17', frame: 12, easing: 'easeInOut', value: -8 },
          { id: 'wk18', frame: 18, easing: 'easeInOut', value: 34 },
          { id: 'wk19', frame: 24, easing: 'easeInOut', value: 0 },
        ],
      },
      {
        id: 'trk_shL', name: 'Left Upper Arm', targetType: 'bone', targetKey: 'shoulderLRot', visible: true, locked: false, color: '#5FA8D3',
        keyframes: [
          { id: 'wk20', frame: 1, easing: 'easeInOut', value: -24 },
          { id: 'wk21', frame: 12, easing: 'easeInOut', value: 28 },
          { id: 'wk22', frame: 24, easing: 'easeInOut', value: -24 },
        ],
      },
      {
        id: 'trk_shR', name: 'Right Upper Arm', targetType: 'bone', targetKey: 'shoulderRRot', visible: true, locked: false, color: '#E07A5F',
        keyframes: [
          { id: 'wk23', frame: 1, easing: 'easeInOut', value: 24 },
          { id: 'wk24', frame: 12, easing: 'easeInOut', value: -28 },
          { id: 'wk25', frame: 24, easing: 'easeInOut', value: 24 },
        ],
      },
    ],
  },
  {
    id: 'jump',
    name: 'Joyful Jump',
    description: 'Anticipation crouch, upward leap with raised arms, soft landing.',
    endFrame: 36,
    tracks: [
      {
        id: 'trk_rootY', name: 'Root Y', targetType: 'bone', targetKey: 'rootY', visible: true, locked: false, color: '#D6B64C',
        keyframes: [
          { id: 'j1', frame: 1, easing: 'easeOut', value: 0 },
          { id: 'j2', frame: 8, easing: 'easeIn', value: 26 },
          { id: 'j3', frame: 18, easing: 'easeOut', value: -72 },
          { id: 'j4', frame: 28, easing: 'easeIn', value: 18 },
          { id: 'j5', frame: 36, easing: 'easeOut', value: 0 },
        ],
      },
      {
        id: 'trk_shL', name: 'Left Upper Arm', targetType: 'bone', targetKey: 'shoulderLRot', visible: true, locked: false, color: '#5FA8D3',
        keyframes: [
          { id: 'j6', frame: 1, easing: 'easeOut', value: 10 },
          { id: 'j7', frame: 8, easing: 'easeInOut', value: 35 },
          { id: 'j8', frame: 18, easing: 'easeOut', value: 145 },
          { id: 'j9', frame: 36, easing: 'easeInOut', value: 10 },
        ],
      },
      {
        id: 'trk_shR', name: 'Right Upper Arm', targetType: 'bone', targetKey: 'shoulderRRot', visible: true, locked: false, color: '#E07A5F',
        keyframes: [
          { id: 'j10', frame: 1, easing: 'easeOut', value: -10 },
          { id: 'j11', frame: 8, easing: 'easeInOut', value: -35 },
          { id: 'j12', frame: 18, easing: 'easeOut', value: -145 },
          { id: 'j13', frame: 36, easing: 'easeInOut', value: -10 },
        ],
      },
      {
        id: 'trk_knL', name: 'Left Shin', targetType: 'bone', targetKey: 'kneeLRot', visible: true, locked: false, color: '#81B29A',
        keyframes: [
          { id: 'j14', frame: 1, easing: 'linear', value: 0 },
          { id: 'j15', frame: 8, easing: 'easeInOut', value: -42 },
          { id: 'j16', frame: 18, easing: 'easeOut', value: -18 },
          { id: 'j17', frame: 28, easing: 'easeIn', value: -30 },
          { id: 'j18', frame: 36, easing: 'easeOut', value: 0 },
        ],
      },
      {
        id: 'trk_knR', name: 'Right Shin', targetType: 'bone', targetKey: 'kneeRRot', visible: true, locked: false, color: '#C59FC9',
        keyframes: [
          { id: 'j19', frame: 1, easing: 'linear', value: 0 },
          { id: 'j20', frame: 8, easing: 'easeInOut', value: 42 },
          { id: 'j21', frame: 18, easing: 'easeOut', value: 18 },
          { id: 'j22', frame: 28, easing: 'easeIn', value: 30 },
          { id: 'j23', frame: 36, easing: 'easeOut', value: 0 },
        ],
      },
    ],
  },
  {
    id: 'talk',
    name: 'Dialogue Talk',
    description: 'Synchronized viseme lip-sync sequence with subtle head and hand gestures.',
    endFrame: 48,
    tracks: [
      {
        id: 'trk_viseme', name: 'Mouth Viseme', targetType: 'viseme', targetKey: 'viseme', visible: true, locked: false, color: '#E07A5F',
        keyframes: [
          { id: 't1', frame: 1, easing: 'step', value: 'Rest' },
          { id: 't2', frame: 5, easing: 'step', value: 'AI' },
          { id: 't3', frame: 10, easing: 'step', value: 'L' },
          { id: 't4', frame: 14, easing: 'step', value: 'O' },
          { id: 't5', frame: 20, easing: 'step', value: 'MBP' },
          { id: 't6', frame: 24, easing: 'step', value: 'E' },
          { id: 't7', frame: 30, easing: 'step', value: 'WQ' },
          { id: 't8', frame: 36, easing: 'step', value: 'FV' },
          { id: 't9', frame: 41, easing: 'step', value: 'AI' },
          { id: 't10', frame: 46, easing: 'step', value: 'Rest' },
        ],
      },
      {
        id: 'trk_headRot', name: 'Head Nod', targetType: 'bone', targetKey: 'headRot', visible: true, locked: false, color: '#E5C965',
        keyframes: [
          { id: 't11', frame: 1, easing: 'easeInOut', value: 0 },
          { id: 't12', frame: 12, easing: 'easeInOut', value: 6 },
          { id: 't13', frame: 26, easing: 'easeInOut', value: -5 },
          { id: 't14', frame: 38, easing: 'easeInOut', value: 4 },
          { id: 't15', frame: 48, easing: 'easeInOut', value: 0 },
        ],
      },
      {
        id: 'trk_elR', name: 'Right Hand Gesture', targetType: 'bone', targetKey: 'elbowRRot', visible: true, locked: false, color: '#F09D85',
        keyframes: [
          { id: 't16', frame: 1, easing: 'easeInOut', value: -10 },
          { id: 't17', frame: 14, easing: 'easeInOut', value: 38 },
          { id: 't18', frame: 30, easing: 'easeInOut', value: 18 },
          { id: 't19', frame: 48, easing: 'easeInOut', value: -10 },
        ],
      },
    ],
  },
];

export const DELETED_BASE_CHARACTER_IDS = new Set([
  'char_clara',
  'char_kwame',
  'char_zuri',
  'char_lucia',
]);

export const DELETED_BASE_MASTER_IDS = new Set([
  'master_clara',
  'master_kwame',
  'master_zuri',
  'master_lucia',
]);

export function createBlankCharacter(): CharacterSpec {
  return {
    id: 'char_untitled',
    masterId: 'master_untitled',
    name: 'Untitled Character',
    category: 'adult',
    description: '',
    skinTone: '#8C939E',
    freckles: false,
    hairColor: '#2B2F35',
    hairStyle: 'bald',
    eyeColor: '#1E2126',
    eyeStyle: 'round',
    facialHair: 'none',
    expression: 'neutral',
    viseme: 'Rest',
    topStyle: 'tshirt',
    topColor: '#525964',
    topAccentColor: '#3E434B',
    bottomStyle: 'trousers',
    bottomColor: '#353A42',
    shoeStyle: 'sneakers',
    shoeColor: '#26292F',
    lineColor: '#181A1E',
    lineWidth: 2,
    proportions: {
      height: 1,
      headScale: 1,
      shoulderWidth: 1,
      torsoLength: 1,
      waistWidth: 1,
      hipWidth: 1,
      armLength: 1,
      legLength: 1,
    },
    attachments: [],
    morphs: {
      smile: 0,
      browRaise: 0,
      browFurrow: 0,
      blink: 0,
      eyeLookX: 0,
      eyeLookY: 0,
      jawOpen: 0,
      cheekPuff: 0,
    },
    pose: { ...DEFAULT_POSE },
    ikEnabled: { arm_l: true, arm_r: true, leg_l: true, leg_r: true },
    boneWeights: {
      head: 0.95,
      torso: 0.92,
      arm_l: 0.9,
      arm_r: 0.9,
      leg_l: 0.92,
      leg_r: 0.92,
    },
    protectFace: true,
    customBones: [],
    customBonePose: {},
    autoBehavior: { ...DEFAULT_CHARACTER_AUTO_BEHAVIOR },
    smartBoneDrivers: [
      {
        id: 'sbd_smile_jaw',
        name: 'Arm Raise → Joyful Smile',
        sourceBoneKey: 'shoulderRRot',
        triggerMinDeg: -40,
        triggerMaxDeg: -135,
        targetMorphKey: 'smile',
        targetValue: 0.75,
        enabled: false,
      },
      {
        id: 'sbd_head_brow',
        name: 'Head Tilt → Brow Lift',
        sourceBoneKey: 'headRot',
        triggerMinDeg: 8,
        triggerMaxDeg: 35,
        targetMorphKey: 'browRaise',
        targetValue: 0.55,
        enabled: false,
      },
    ],
  };
}

export function stripDeletedBaseCharacters(project: StudioProject): { project: StudioProject; changed: boolean } {
  const isDeletedMain =
    DELETED_BASE_CHARACTER_IDS.has(project.character?.id) ||
    DELETED_BASE_MASTER_IDS.has(project.character?.masterId);
  const hasLegacyCharLayer = project.layers.some(
    (l) => l.kind === 'character' && l.name === 'Character Rig (Clara)'
  );
  const filteredExtras = (project.scene.extraCharacters || []).filter(
    (ec) => !DELETED_BASE_CHARACTER_IDS.has(ec.id) && !DELETED_BASE_MASTER_IDS.has(ec.masterId)
  );
  const extrasChanged = filteredExtras.length !== (project.scene.extraCharacters || []).length;
  const retainedExtraIds = new Set(filteredExtras.map((character) => character.id));
  const filteredCharacterAudio = Object.fromEntries(
    Object.entries(project.characterAudio || {}).filter(([characterId]) => retainedExtraIds.has(characterId))
  );
  const audioBindingsChanged = Object.keys(filteredCharacterAudio).length !== Object.keys(project.characterAudio || {}).length;

  if (!isDeletedMain && !hasLegacyCharLayer && !extrasChanged && !audioBindingsChanged) {
    return { project, changed: false };
  }

  return {
    changed: true,
    project: {
      ...project,
      character: isDeletedMain ? createBlankCharacter() : project.character,
      layers:
        isDeletedMain || hasLegacyCharLayer
          ? project.layers.map((l) =>
              l.kind === 'character'
                ? {
                    ...l,
                    name: l.name === 'Character Rig (Clara)' ? 'Character Rig' : l.name,
                    visible: isDeletedMain ? false : l.visible,
                  }
                : l
            )
          : project.layers,
      scene: extrasChanged
        ? { ...project.scene, extraCharacters: filteredExtras }
        : project.scene,
      characterAudio: audioBindingsChanged ? filteredCharacterAudio : project.characterAudio,
    },
  };
}

export function createDefaultProject(): StudioProject {
  const now = new Date().toISOString();
  const baseChar = createBlankCharacter();
  return {
    id: `proj_${Date.now()}`,
    schemaVersion: 1,
    name: 'Untitled Studio Scene',
    createdAt: now,
    updatedAt: now,
    settings: {
      width: 1280,
      height: 720,
      fps: 24,
      startFrame: 1,
      endFrame: 48,
      colorProfile: 'sRGB',
      gridSize: 40,
      snapToGrid: false,
      showGrid: true,
      showAxes: true,
      showSafeArea: true,
      showOnionSkin: false,
      onionBefore: 2,
      onionAfter: 1,
      showBones: false,
      showAnchors: false,
      showWeightHeatmap: false,
      groundY: 190,
      autoGroundAssets: true,
      showInputPreview: true,
      autoConvertLibraryAssets: true,
    },
    character: baseChar,
    layers: [
      { id: 'lyr_char', name: 'Character Rig', visible: false, locked: false, opacity: 1, blendMode: 'normal', order: 2, kind: 'character' },
      { id: 'lyr_vec', name: 'Vector Illustration', visible: true, locked: false, opacity: 1, blendMode: 'normal', order: 1, kind: 'vector' },
    ],
    shapes: [],
    tracks: JSON.parse(JSON.stringify(MOTION_PRESETS[0].tracks)) as AnimationTrack[],
    scene: {
      backgroundType: 'savanna',
      backgroundColor: '#2A2E34',
      backgroundColor2: '#1C1F24',
      brightness: 100,
      contrast: 100,
      saturation: 100,
      activeCameraId: 'main',
      cameras: [
        { id: 'main', name: 'Main Camera', x: 0, y: 0, zoom: 1, rotation: 0, locked: false },
        { id: 'secondary', name: 'Close-Up Cam', x: 0, y: -95, zoom: 1.85, rotation: 0, locked: false },
        { id: 'custom', name: 'Wide Cam', x: 0, y: 10, zoom: 0.78, rotation: 0, locked: false },
      ],
      props: [
        { id: 'sp_acacia', assetId: 'vec_acacia', name: 'Savanna Acacia', x: -240, y: 65, scale: 1.15, rotation: 0, opacity: 1, layer: 'bg', svgContent: VECTOR_PROP_SVGS.acacia_tree },
        { id: 'sp_hut', assetId: 'vec_hut', name: 'Village Hut', x: 255, y: 82, scale: 0.9, rotation: 0, opacity: 1, layer: 'bg', svgContent: VECTOR_PROP_SVGS.traditional_hut },
        { id: 'sp_cloud', assetId: 'vec_cloud', name: 'Cumulus Cloud', x: -120, y: -185, scale: 1.0, rotation: 0, opacity: 0.85, layer: 'bg', svgContent: VECTOR_PROP_SVGS.cloud_soft },
      ],
      activeVfx: 'none',
      vfxIntensity: 60,
      vfxWind: 15,
      vfxColor: '#D6B64C',
      extraCharacters: [],
    },
    audio: {
      fileName: null,
      durationSec: 2,
      samplePeaks: [],
      volume: 0.8,
      muted: false,
      dialogueText: 'Welcome to Royalty 2D Studio!',
      markers: [
        { id: 'am_1', timeSec: 0.2, frame: 5, viseme: 'WQ', label: 'Wel-' },
        { id: 'am_2', timeSec: 0.45, frame: 11, viseme: 'E', label: '-come' },
        { id: 'am_3', timeSec: 0.7, frame: 17, viseme: 'O', label: 'Roy-' },
        { id: 'am_4', timeSec: 0.95, frame: 23, viseme: 'AI', label: '-al-ty' },
        { id: 'am_5', timeSec: 1.35, frame: 32, viseme: 'U', label: 'Stu-' },
        { id: 'am_6', timeSec: 1.6, frame: 38, viseme: 'O', label: '-di-o' },
      ],
    },
    characterAudio: {},
  };
}
