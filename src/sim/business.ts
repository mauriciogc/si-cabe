// Business identity (visual pass 2, phase 6, user's list in docs/negocios.md, 2026-12-20): every delivery place gets a
// name of its own ("la Panadería La Espiga", "la Farmacia La Milagrosa"), never "el Local 35"; its kind (giro) picks
// the family, the rooftop icon and the colours; the town picks the flavour of the names and which kinds fill the
// places that had none. A few kinds belong to the made-up chains, which repeat across the map with their own colours.
// Pure (no three.js): level.ts assigns, town.ts draws.

export type Icon =
  | 'bread' | 'cake' | 'cone' | 'cup' | 'taco' | 'pizza' | 'burger' | 'fish' | 'chicken' | 'pot' | 'cross' | 'tooth'
  | 'glasses' | 'paw' | 'scissors' | 'pole' | 'shoe' | 'diamond' | 'clock' | 'pencil' | 'book' | 'screen' | 'gamepad'
  | 'guitar' | 'sofa' | 'bed' | 'tire' | 'wrench' | 'bucket' | 'key' | 'drop' | 'tank' | 'flower' | 'tree' | 'star'
  | 'ball' | 'film' | 'bottle' | 'box' | 'shirt' | 'spool' | 'anchor' | 'camera' | 'bulb' | 'none';

export interface Biz {
  /** The kind as said in a sentence, with its article: 'la Panadería'. */
  type: string;
  icon: Icon;
  /** Walls and trim/sign colour. */
  main: number;
  accent: number;
  chain?: string;
  /** A civic place's own building (town.ts dresses the shop block as it): church, town hall, market… */
  civic?: CivicStyle;
  /** The town it stands in (0–5, -1 none): how its rooftop icon is mounted. */
  town?: number;
}
export type CivicStyle = 'church' | 'hall' | 'market' | 'sports' | 'transport' | 'party' | 'quiet';

/** Kinds: [article + kind, icon, main, accent, proper-name pool key ('' = a civic place: no proper name)]. */
type Kind = [string, Icon, number, number, string];
const K: Record<string, Kind> = {
  // food
  panaderia: ['la Panadería', 'bread', 0xf3d9a4, 0xb5723c, 'pan'],
  pasteleria: ['la Pastelería', 'cake', 0xf7d0dc, 0xd9668c, 'dulce'],
  dulceria: ['la Dulcería', 'cake', 0xfbe0ef, 0xe0559a, 'dulce'],
  chocolateria: ['la Chocolatería', 'cake', 0xe8cdb4, 0x7a4a2c, 'dulce'],
  heladeria: ['la Heladería', 'cone', 0xd6f2ee, 0xf07aa8, 'frio'],
  neveria: ['la Nevería', 'cone', 0xdff3fb, 0x4fb3d9, 'frio'],
  paleteria: ['la Paletería', 'cone', 0xfbe6c8, 0xef7d4f, 'frio'],
  cafeteria: ['la Cafetería', 'cup', 0xeadbc8, 0x8a5a3c, 'cafe'],
  juguera: ['la Juguería', 'cup', 0xfff0c4, 0xf29a2e, 'fresco'],
  taqueria: ['la Taquería', 'taco', 0xfde3b0, 0xd9452b, 'taco'],
  birrieria: ['la Birriería', 'pot', 0xf4d2b4, 0xa8432a, 'taco'],
  lonceria: ['la Lonchería', 'burger', 0xfff0c4, 0xd9452b, 'taco'],
  hamburgueseria: ['la Hamburguesería', 'burger', 0xffe7a8, 0xd9452b, 'taco'],
  pizzeria: ['la Pizzería', 'pizza', 0xfbe1c8, 0xc8402e, 'pizza'],
  fonda: ['la Fonda', 'pot', 0xf6dcc0, 0x3f7f4a, 'fonda'],
  cocina: ['la Cocina Económica', 'pot', 0xf6e2c6, 0x3f7f4a, 'fonda'],
  restaurante: ['el Restaurante', 'pot', 0xf3e6d6, 0x2f6f8f, 'fonda'],
  marisqueria: ['la Marisquería', 'fish', 0xd4f1ee, 0xef7357, 'mar'],
  pescaderia: ['la Pescadería', 'fish', 0xd8eef7, 0x2f7fb8, 'mar'],
  cocteleria: ['la Coctelería', 'cup', 0xfde0d4, 0x2fb0a8, 'mar'],
  cantina: ['la Cantina', 'bottle', 0xe9d8b8, 0x7a2a2a, 'cantina'],
  vinateria: ['la Vinatería', 'bottle', 0xeed9c8, 0x7a2a4a, 'cantina'],
  tortilleria: ['la Tortillería', 'taco', 0xfaf0d0, 0xc99a2e, 'casero'],
  polleria: ['la Pollería', 'chicken', 0xfff3b0, 0xe0a020, 'casero'],
  carniceria: ['la Carnicería', 'pot', 0xfbe8e4, 0xc83a3a, 'casero'],
  fruteria: ['la Frutería', 'box', 0xe6f5d0, 0xe8732c, 'fresco'],
  recauderia: ['la Recaudería', 'box', 0xe4f2d4, 0x4f9a3c, 'fresco'],
  cremeria: ['la Cremería', 'bottle', 0xfdf6e4, 0x5a9ad0, 'casero'],
  abarrotes: ['los Abarrotes', 'box', 0xfbe9c8, 0xd9452b, 'abarrotes'],
  minisuper: ['el Minisúper', 'box', 0xf2e6d8, 0xd9452b, 'abarrotes'],
  // health, pets, beauty
  farmacia: ['la Farmacia', 'cross', 0xe8f5ea, 0x2f9a55, 'salud'],
  consultorio: ['el Consultorio', 'cross', 0xeef4f8, 0x3f7fc8, 'salud'],
  clinica: ['la Clínica', 'cross', 0xeef4f8, 0x3f7fc8, 'salud'],
  laboratorio: ['el Laboratorio', 'bottle', 0xeef2f8, 0x5a6fd0, 'salud'],
  dentista: ['el Dentista', 'tooth', 0xeaf6f8, 0x2fa0c8, 'sonrisa'],
  optica: ['la Óptica', 'glasses', 0xeef0f8, 0x3a3a6a, 'salud'],
  veterinaria: ['la Veterinaria', 'paw', 0xdff4ea, 0x3fae8a, 'mascota'],
  estetica_canina: ['la Estética Canina', 'paw', 0xf8e4ee, 0xd9669a, 'mascota'],
  mascotas: ['la Tienda de Mascotas', 'paw', 0xfdf0d0, 0xe08a2e, 'mascota'],
  peluqueria: ['la Peluquería', 'pole', 0xf2e4f4, 0xc83a3a, 'belleza'],
  barberia: ['la Barbería', 'pole', 0xe8e4dc, 0xc83a3a, 'belleza'],
  estetica: ['la Estética', 'scissors', 0xf8e0ec, 0xc8508a, 'belleza'],
  spa: ['el Spa', 'flower', 0xe8f4ee, 0x6fae9a, 'belleza'],
  gimnasio: ['el Gimnasio', 'ball', 0xe4e8f0, 0x2f3f6f, 'fuerza'],
  // fashion, tech, office
  zapateria: ['la Zapatería', 'shoe', 0xf4e4d4, 0x8a4a2a, 'moda'],
  boutique: ['la Boutique', 'shirt', 0xf8e4ee, 0x9a3a6a, 'moda'],
  sastreria: ['la Sastrería', 'spool', 0xece4d8, 0x3a4a6a, 'costura'],
  merceria: ['la Mercería', 'spool', 0xfbe8f0, 0xd04a7a, 'costura'],
  joyeria: ['la Joyería', 'diamond', 0xf2eef8, 0x6a4ab0, 'lujo'],
  relojeria: ['la Relojería', 'clock', 0xefe8dc, 0x6a5030, 'lujo'],
  perfumeria: ['la Perfumería', 'bottle', 0xf6e8f6, 0xa04ab0, 'lujo'],
  electronica: ['la Electrónica', 'screen', 0xe4ecf4, 0x2f5f9f, 'tec'],
  computo: ['el Centro de Cómputo', 'screen', 0xe4eef4, 0x2f7f9f, 'tec'],
  videojuegos: ['los Videojuegos', 'gamepad', 0xece4f8, 0x6a3ab0, 'tec'],
  cafe_internet: ['el Café Internet', 'screen', 0xe8ecf4, 0x3a6ab0, 'tec'],
  musica: ['la Tienda de Música', 'guitar', 0xf4e4d4, 0xb04a2a, 'musica'],
  notaria: ['la Notaría', 'pencil', 0xece8e0, 0x6a5a30, 'oficina'],
  inmobiliaria: ['la Inmobiliaria', 'key', 0xe8eef0, 0x2f6f6f, 'oficina'],
  banco: ['el Banco', 'diamond', 0xe8e4d8, 0x2f5f3f, 'banco'],
  // home, building, workshops
  muebleria: ['la Mueblería', 'sofa', 0xf0e4d0, 0x4f7f4a, 'hogar'],
  colchoneria: ['la Colchonería', 'bed', 0xece4f4, 0x6a4ab0, 'hogar'],
  lamparas: ['la Tienda de Lámparas', 'bulb', 0xfdf2d0, 0xd9a02e, 'hogar'],
  ferreteria: ['la Ferretería', 'bucket', 0xf2e4d0, 0xe0702e, 'fierro'],
  tlapaleria: ['la Tlapalería', 'bucket', 0xf0e8d4, 0xc8602e, 'fierro'],
  vidrieria: ['la Vidriería', 'screen', 0xe4f0f4, 0x3a8ab0, 'vidrio'],
  herreria: ['la Herrería', 'wrench', 0xe4e4e4, 0x4a4a5a, 'fierro'],
  carpinteria: ['la Carpintería', 'tree', 0xf0dcc0, 0x8a5a2a, 'madera'],
  maderera: ['la Maderería', 'tree', 0xf0dcc0, 0x8a5a2a, 'madera'],
  taller: ['el Taller', 'wrench', 0xe4e4e8, 0x3a5a8a, 'motor'],
  llantera: ['la Llantera', 'tire', 0xe8e4dc, 0x2a2a2a, 'motor'],
  desponchado: ['el Desponchado', 'tire', 0xf4e8b0, 0x2a2a2a, 'motor'],
  refaccionaria: ['la Refaccionaria', 'wrench', 0xe8e8e0, 0xd04a2a, 'motor'],
  autolavado: ['el Autolavado', 'drop', 0xdff0fb, 0x2f8fd0, 'motor'],
  gasolinera: ['la Gasolinera', 'drop', 0xfff0c0, 0xef7a1e, 'motor'],
  gasera: ['la Gasera', 'tank', 0xf2ecdc, 0xc83a3a, 'motor'],
  purificadora: ['la Purificadora', 'drop', 0xe4f2fb, 0x2f7fd0, 'agua'],
  lavanderia: ['la Lavandería', 'drop', 0xe4f4fb, 0x4fb0d9, 'limpio'],
  tintoreria: ['la Tintorería', 'shirt', 0xece8f4, 0x5a4ab0, 'limpio'],
  cerrajeria: ['la Cerrajería', 'key', 0xf2ead0, 0xb08a2e, 'fierro'],
  // paper, nature, fun
  papeleria: ['la Papelería', 'pencil', 0xfdf3c8, 0x2f6fd0, 'papel'],
  imprenta: ['la Imprenta', 'book', 0xeef0f4, 0x2fa0c8, 'papel'],
  libreria: ['la Librería', 'book', 0xf2e8d8, 0x6a3a2a, 'papel'],
  florería: ['la Florería', 'flower', 0xfbe4ec, 0xd9467a, 'flor'],
  vivero: ['el Vivero', 'tree', 0xe2f2d8, 0x3f8a3a, 'flor'],
  jugueteria: ['la Juguetería', 'ball', 0xfdeac8, 0xe0452b, 'juego'],
  artesanias: ['las Artesanías', 'pot', 0xf4dcc4, 0xb0502a, 'arte'],
  galeria: ['la Galería', 'star', 0xf4f0e8, 0x3a3a3a, 'arte'],
  fotografia: ['la Fotografía', 'camera', 0xeceef2, 0x2a2a3a, 'arte'],
  recuerdos: ['la Tienda de Recuerdos', 'star', 0xfdecc8, 0x2fb0a8, 'mar'],
  surf: ['la Escuela de Surf', 'anchor', 0xd8f2f4, 0x2f9ab0, 'mar'],
  lanchas: ['la Renta de Lanchas', 'anchor', 0xdcecf8, 0x2a5a9a, 'mar'],
  bicis: ['la Renta de Bicis', 'tire', 0xe4f4e0, 0x3f9a5a, 'juego'],
  pesca: ['la Tienda de Pesca', 'fish', 0xe0eef0, 0x3a7a6a, 'lago'],
  kayaks: ['la Renta de Kayaks', 'anchor', 0xe0f0f4, 0xe0702e, 'lago'],
  cine: ['el Cine', 'film', 0xf0e4e8, 0xb02a3a, 'show'],
  teatro: ['el Teatro', 'star', 0xf2e4d4, 0x8a2a3a, 'show'],
  boliche: ['el Boliche', 'ball', 0xeae4f4, 0x4a3ab0, 'juego'],
  billar: ['el Billar', 'ball', 0xe0ecdc, 0x2a6a3a, 'juego'],
  karaoke: ['el Karaoke', 'guitar', 0xf4e0f4, 0xb02aa0, 'show'],
  hotel: ['el Hotel', 'bed', 0xf2ece0, 0x2f5f8f, 'hotel'],
  motel: ['el Motel', 'bed', 0xf4e4ec, 0xd9467a, 'hotel'],
  hostal: ['el Hostal', 'bed', 0xece8dc, 0x3f8a6a, 'hotel'],
  posada: ['la Posada', 'bed', 0xf4e4d0, 0x9a5a2a, 'hotel'],
  meson: ['el Mesón', 'bed', 0xf0e0cc, 0x8a4a2a, 'hotel'],
  bodega: ['la Bodega', 'box', 0xe4e0d8, 0x6a6a5a, 'carga'],
  fabrica: ['la Fábrica', 'wrench', 0xe0dcd4, 0x5a5a6a, 'carga'],
  almacen: ['el Almacén', 'box', 0xe8e0d0, 0x8a6a3a, 'carga'],
  paqueteria: ['la Paquetería', 'box', 0xfff0b0, 0x2a2a2a, 'carga'],
  // (places off the street, World Polish 2026-12-20)
  tienda_club: ['la Tienda del Club', 'ball', 0xd8f2f0, 0x2bb3b1, 'club'],
  torteria: ['la Tortería', 'burger', 0xfde3b0, 0xd9452b, 'taco'],
  elotes: ['el Puesto de Elotes', 'cone', 0xfff0b8, 0x3f8a3a, 'casero'],
  cocos: ['el Puesto de Cocos', 'cup', 0xe6f5d0, 0x3f8a3a, 'fresco'],
  aguas: ['las Aguas Frescas', 'cup', 0xe0f4f8, 0xef7d4f, 'fresco'],
};
/** Kinds that make sense where a place lies off the street (World Polish 2026-12-20). */
const CTX_KINDS: Record<string, string[]> = {
  stadium: ['tienda_club', 'torteria', 'hamburgueseria', 'recuerdos', 'aguas'],
  park: ['elotes', 'heladeria', 'paleteria', 'aguas', 'cafeteria', 'jugueteria', 'bicis', 'florería'],
  island: ['florería', 'elotes', 'aguas', 'neveria', 'paleteria'],
  pier: ['marisqueria', 'cocteleria', 'cocos', 'pescaderia', 'lanchas', 'paleteria', 'recuerdos', 'surf'],
  bridge: ['cocos', 'aguas', 'paleteria', 'elotes'],
};

/** The places already named after a kind (zone-fixed.ts, ZONE_NAMES): their kind key. A name not here is civic. */
const BY_NAME: Record<string, string> = {
  'la Taquería': 'taqueria', 'la Panadería': 'panaderia', 'la Farmacia': 'farmacia', 'el Cine': 'cine', 'el Gimnasio': 'gimnasio',
  'el Hotel': 'hotel', 'el Banco': 'banco', 'la Lavandería': 'lavanderia', 'la Tortillería': 'tortilleria', 'la Ferretería': 'ferreteria',
  'la Papelería': 'papeleria', 'la Florería': 'florería', 'la Veterinaria': 'veterinaria', 'el Dentista': 'dentista', 'la Pizzería': 'pizzeria',
  'la Heladería': 'heladeria', 'la Cafetería': 'cafeteria', 'la Peluquería': 'peluqueria', 'la Zapatería': 'zapateria', 'la Mueblería': 'muebleria',
  'la Juguetería': 'jugueteria', 'el Taller': 'taller', 'la Gasolinera': 'gasolinera', 'la Lonchería': 'lonceria', 'la Carnicería': 'carniceria',
  'la Pollería': 'polleria', 'la Frutería': 'fruteria', 'la Paletería': 'paleteria', 'la Tienda de Recuerdos': 'recuerdos', 'la Pescadería': 'pescaderia', 'la Nevería': 'neveria', 'la Dulcería': 'dulceria',
  'la Pastelería': 'pasteleria', 'la Cremería': 'cremeria', 'la Recaudería': 'recauderia', 'la Tlapalería': 'tlapaleria', 'la Vidriería': 'vidrieria',
  'la Herrería': 'herreria', 'la Carpintería': 'carpinteria', 'la Imprenta': 'imprenta', 'la Óptica': 'optica', 'la Clínica': 'clinica',
  'el Laboratorio': 'laboratorio', 'el Consultorio': 'consultorio', 'la Notaría': 'notaria', 'el Teatro': 'teatro', 'la Galería': 'galeria',
  'el Boliche': 'boliche', 'el Billar': 'billar', 'el Hostal': 'hostal', 'el Motel': 'motel', 'la Posada': 'posada', 'el Mesón': 'meson',
  'la Fonda': 'fonda', 'la Cantina': 'cantina', 'la Marisquería': 'marisqueria', 'la Birriería': 'birrieria', 'el Café Internet': 'cafe_internet',
  'la Tienda de Música': 'musica', 'la Sastrería': 'sastreria', 'la Mercería': 'merceria', 'la Joyería': 'joyeria', 'la Relojería': 'relojeria',
  'la Llantera': 'llantera', 'el Autolavado': 'autolavado', 'el Desponchado': 'desponchado', 'la Refaccionaria': 'refaccionaria',
  'el Vivero': 'vivero', 'la Bodega': 'bodega', 'la Fábrica': 'fabrica', 'el Almacén': 'almacen', 'la Purificadora': 'purificadora',
  'la Gasera': 'gasera',
};

/** Civic places keep their name; their look: [icon, main, accent]. */
const CIVIC: Record<string, [Icon, number, number, CivicStyle?]> = {
  // (user 2026-12-20, "termina la identidad": these were plain boxes with a sign; each now gets its building)
  'la Iglesia': ['none', 0xf6e7c4, 0xc8763a, 'church'], 'la Capilla': ['none', 0xf7efe0, 0x3f7fa8, 'church'],
  'el Convento': ['none', 0xeedcc0, 0x9a5a3a, 'church'], 'el Seminario': ['none', 0xf0e4cc, 0x7a4a6a, 'church'],
  'el Ayuntamiento': ['none', 0xf4ead8, 0x2f8a6a, 'hall'], 'el Juzgado': ['none', 0xeceae4, 0x4a4a6a, 'hall'],
  'el Archivo': ['book', 0xe8e0cc, 0x6a4a2a, 'hall'], 'el Correo': ['none', 0xf6e6c8, 0x2f5fa0, 'hall'],
  'la Aduana': ['box', 0xe4eae8, 0x2f6a7a, 'hall'], 'la Casa de Cultura': ['guitar', 0xf8dcc8, 0xc8503a, 'hall'],
  'el Mercado': ['box', 0xfbe2b8, 0xe0452b, 'market'], 'el Tianguis': ['box', 0xfde8c8, 0xe07a2b, 'market'],
  'el Mercado de Artesanías': ['star', 0xf8e0d0, 0xd0407a, 'market'],
  'la Arena': ['star', 0xe8e4f4, 0x6a3ab0, 'sports'], 'el Lienzo Charro': ['star', 0xf4e2c4, 0xa8432a, 'sports'],
  'la Unidad Deportiva': ['ball', 0xe4f0e4, 0x2f8a4a, 'sports'], 'la Alberca': ['drop', 0xd8f0f8, 0x2f9fd0, 'sports'],
  'el Club': ['ball', 0xe4eaf4, 0x2f4f9f, 'sports'], 'la Torería': ['star', 0xf6e0c8, 0xc8302a, 'sports'],
  'la Central de Autobuses': ['none', 0xe8eef4, 0x2f6fd0, 'transport'], 'el Estacionamiento': ['none', 0xe8e8ec, 0x2f5fb0, 'transport'],
  'el Salón de Fiestas': ['star', 0xfbe0ec, 0xe0459a, 'party'], 'el Kiosco': ['none', 0xf4ecdc, 0x2bb3b1, 'party'],
  'el Asilo': ['flower', 0xf2ece0, 0x6a9a7a, 'quiet'], 'la Funeraria': ['none', 0xe6e2e4, 0x4a3a4a, 'quiet'],
  'el Hospital': ['cross', 0xf2f4f6, 0xc83a3a], 'la Clínica': ['cross', 0xf2f4f6, 0x3f7fc8], 'la Escuela': ['pencil', 0xf6ecd0, 0x2f6fd0],
  'la Primaria': ['pencil', 0xf6ecd0, 0x2f6fd0], 'la Secundaria': ['book', 0xf0ecd8, 0x2f5fa0], 'la Prepa': ['book', 0xece8dc, 0x6a3a8a],
  'la Universidad': ['book', 0xece4d4, 0x7a2a3a], 'el Kínder': ['ball', 0xfdeac8, 0xe0452b], 'la Guardería': ['ball', 0xfbe4ec, 0xe06a9a],
  'la Biblioteca': ['book', 0xf0e6d4, 0x6a3a2a], 'el Museo': ['star', 0xf0ece4, 0x5a4a3a], 'el Acuario': ['fish', 0xd8eef7, 0x2f7fb8],
  'el Zoológico': ['paw', 0xe6f2d4, 0x5a8a2a], 'el Planetario': ['star', 0xe4e4f4, 0x2a2a6a], 'la Radio': ['guitar', 0xf4e4e4, 0xc83a3a],
  // the beaches' places (user 2026-12-21, docs/playa.md): their own names, turquoise like the beach's sign
  'Las Hamacas': ['tree', 0xd8f4ee, 0x239e9d], 'La Playita': ['star', 0xfdf0d2, 0xe9574e], 'Los Camastros': ['bed', 0xfbe6dc, 0xe8795d],
  'El Coco Loco': ['cup', 0xe6f5d0, 0x3f8a3a], 'El Salvavidas': ['cross', 0xfbe2dc, 0xd8402f], 'La Escuelita de Surf': ['anchor', 0xd8f2f4, 0x2f9ab0],
  'La Cancha': ['ball', 0xfdf0c8, 0xe0a02b], 'El Salvavidas Poniente': ['cross', 0xfbe2dc, 0xd8402f], 'El Salvavidas Oriente': ['cross', 0xfbe2dc, 0xd8402f],
  // Playa El Chapuzón's (2026-12-22)
  'Las Palmeras': ['tree', 0xd8f4ee, 0x239e9d], 'Los Castillitos': ['star', 0xfdf0d2, 0xe9574e], 'Las Sombrillas': ['bed', 0xfbe6dc, 0xe8795d],
  'La Palapa': ['cup', 0xe6f5d0, 0x3f8a3a], 'El Vigía': ['cross', 0xfbe2dc, 0xd8402f], 'El Vigía Poniente': ['cross', 0xfbe2dc, 0xd8402f],
  'El Vigía Oriente': ['cross', 0xfbe2dc, 0xd8402f], 'Los Kayaks': ['anchor', 0xd8f2f4, 0x2f9ab0], 'La Canchita': ['ball', 0xfdf0c8, 0xe0a02b],
  'el Periódico': ['book', 0xeeeeee, 0x2a2a2a], 'los Bomberos': ['drop', 0xf4dcd4, 0xc8302a], 'la Comandancia': ['star', 0xe4e8f0, 0x2a3a6a],
};

/** Proper names per pool. */
const POOL: Record<string, string[]> = {
  pan: ['La Espiga', 'El Trigal', 'La Conchita', 'El Horno Feliz', 'Pan Calientito', 'La Hogaza', 'El Molino'],
  dulce: ['La Cereza', 'Dulce Antojo', 'El Merengue', 'Azúcar Morena', 'La Fresa'],
  frio: ['El Iglú', 'La Michoacana', 'Polo Norte', 'El Pingüino', 'La Nieve'],
  cafe: ['La Taza', 'El Grano', 'Café de Olla', 'La Tertulia', 'El Cafecito'],
  fresco: ['El Huerto', 'La Naranja', 'Doña Mago', 'El Mango', 'La Sandía'],
  taco: ['El Güero', 'Los Compadres', 'El Trompo', 'Don Chuy', 'El Pastorcito', 'La Salsa Brava', 'El Taco de Ojo'],
  club: ['Los Cargadores', 'La Porra', 'El Gol', 'La Barra Bahía'],
  pizza: ['Don Toño', 'La Rebanada', 'Nápoles', 'La Masa'],
  fonda: ['Doña Lupe', 'La Cazuela', 'El Fogón', 'Mamá Chela', 'La Sazón'],
  mar: ['El Ancla', 'La Ola', 'El Caracol', 'La Gaviota', 'El Pelícano', 'Mar Azul'],
  cantina: ['El Último Trago', 'La Barrica', 'El Brindis', 'El Último Jalón'],
  casero: ['Doña Rosa', 'El Rancho', 'La Güera', 'Don Pancho', 'La Vaquita'],
  abarrotes: ['Lupita', 'La Esquina', 'Don Beto', 'La Económica', 'El Ahorro', 'Lo Que Quepa'],
  salud: ['San Rafael', 'Del Carmen', 'La Esperanza', 'Santa Fe', 'Buena Salud'],
  mascota: ['Patitas', 'Firulais', 'Huellitas', 'El Arca'],
  belleza: ['Glamour', 'La Tijera de Oro', 'Estilo', 'Divina'],
  fuerza: ['Titán', 'Músculo', 'Fénix'],
  moda: ['El Tacón', 'La Elegancia', 'Moda Mía', 'Pasarela'],
  lujo: ['Brillante', 'El Quilate', 'Esmeralda', 'La Perla'],
  tec: ['Pixel', 'Conecta', 'El Chip', 'Bit a Bit', 'Megabyte'],
  oficina: ['Juárez', 'Del Valle', 'Hidalgo', 'Morelos'],
  banco: ['del Puerto', 'Isleño', 'del Pacífico'],
  hogar: ['El Descanso', 'Casa Bonita', 'El Hogar Feliz', 'La Luz', 'Todo Cabe'],
  fierro: ['El Clavo', 'El Martillo', 'Don Fierro', 'La Tuerca', 'El Serrucho', 'El Tornillo Flojo'],
  motor: ['El Pistón', 'Veloz', 'El Rayo', 'Don Mofle', 'La Curva', 'Échele Reversa'],
  madera: ['El Roble', 'La Viruta', 'El Cedro', 'El Pino'],
  musica: ['La Guitarra', 'Do Re Mi', 'El Bolero'],
  vidrio: ['El Cristal', 'La Ventana', 'Transparente'],
  costura: ['La Aguja', 'El Botón', 'La Puntada', 'El Dedal', 'Métele Hilo'],
  sonrisa: ['Sonrisas', 'Muela Feliz', 'Diente de Oro'],
  agua: ['Cristal', 'Manantial', 'Gota Pura'],
  limpio: ['Burbujas', 'La Espuma', 'Rechinando'],
  papel: ['El Lápiz', 'La Libreta', 'Tinta Azul', 'El Cuaderno'],
  flor: ['La Rosa', 'Bugambilia', 'El Girasol', 'La Orquídea', 'Jardín Edén'],
  juego: ['El Trompo', 'La Canica', 'El Balero', 'Diversión'],
  arte: ['El Barro', 'Manos Mágicas', 'El Telar', 'Color'],
  show: ['Estrella', 'Olimpia', 'Lux', 'Bambú'],
  hotel: ['Paraíso', 'Las Palmas', 'Bella Vista', 'El Descanso', 'Sol y Mar', 'Del Lago'],
  carga: ['del Norte', 'Isleña', 'del Puerto', 'Central'],
  lago: ['El Remo', 'La Trucha', 'El Muelle'],
};

/** Chains (docs/negocios.md): kind → [name, main, accent, how often]. */
const CHAINS: Record<string, [string, number, number, number]> = {
  panaderia: ['Don Bolillo', 0xf3d29a, 0x7a4a2a, 0.4],
  farmacia: ['La Milagrosa', 0xeef7ee, 0x2f9a55, 0.5],
  purificadora: ['Pura Vida', 0xe8f4fb, 0x2f6fd0, 0.6],
  ferreteria: ['Don Tornillo', 0xefe6dc, 0xe0702e, 0.5],
  veterinaria: ['Bigotes', 0xe4f6ee, 0x3fae8a, 0.5],
  papeleria: ['Qué Rollo', 0xfdf3b0, 0x2f5fd0, 0.5],
  lavanderia: ['Plancha Fácil', 0xe4f4fb, 0x4fb0d9, 0.5],
  desponchado: ['La Rodada', 0xfff0a0, 0x2a2a2a, 0.6],
  llantera: ['La Rodada', 0xfff0a0, 0x2a2a2a, 0.4],
  heladeria: ['Qué Frío', 0xf8dcec, 0x2fb0a8, 0.4],
  neveria: ['Qué Frío', 0xf8dcec, 0x2fb0a8, 0.3],
  gasolinera: ['Gallo', 0xfff0b0, 0xef7a1e, 1],
  muebleria: ['El Último Tornillo', 0xeedcc4, 0x3f7f4a, 0.4],
  colchoneria: ['Cinco Minutitos', 0xeee4f8, 0x6a3ab0, 0.6],
  hamburgueseria: ['La Mordida', 0xffe7a0, 0xd9302b, 0.6],
  paqueteria: ['Ahí Va', 0xfff0a0, 0x2a2a2a, 0.7],
  minisuper: ['Yastá', 0xfbe8dc, 0xd9302b, 0.8],
};

/** Kinds that fill the places with no kind, per town (docs/negocios.md "Por pueblo" + the universals), in order. */
const TOWN_KINDS: string[][] = [
  // el Pueblo
  ['abarrotes', 'tortilleria', 'panaderia', 'polleria', 'carniceria', 'ferreteria', 'taqueria', 'papeleria', 'merceria', 'sastreria', 'barberia', 'desponchado', 'fonda', 'farmacia', 'florería', 'purificadora', 'gasera', 'cerrajeria', 'cafeteria', 'heladeria', 'lavanderia', 'veterinaria'],
  // el Mirador
  ['posada', 'meson', 'cafeteria', 'artesanias', 'galeria', 'recuerdos', 'chocolateria', 'restaurante', 'hotel', 'fotografia', 'panaderia', 'neveria', 'vinateria', 'libreria', 'bicis', 'abarrotes', 'farmacia'],
  // el Malecón
  ['marisqueria', 'pescaderia', 'heladeria', 'cocteleria', 'restaurante', 'pizzeria', 'hamburgueseria', 'recuerdos', 'surf', 'hotel', 'motel', 'juguera', 'lanchas', 'cafeteria', 'minisuper', 'farmacia', 'panaderia'],
  // el Centro
  ['banco', 'notaria', 'inmobiliaria', 'joyeria', 'relojeria', 'boutique', 'zapateria', 'optica', 'libreria', 'imprenta', 'electronica', 'videojuegos', 'computo', 'muebleria', 'colchoneria', 'musica', 'perfumeria', 'tintoreria', 'cafeteria', 'restaurante', 'hotel', 'farmacia', 'paqueteria'],
  // los Residenciales
  ['veterinaria', 'estetica_canina', 'mascotas', 'gimnasio', 'lavanderia', 'minisuper', 'pizzeria', 'dentista', 'consultorio', 'estetica', 'spa', 'lamparas', 'cafeteria', 'bicis', 'papeleria', 'ferreteria', 'panaderia', 'farmacia'],
  // el Barrio del Lago
  ['vivero', 'florería', 'pesca', 'kayaks', 'restaurante', 'cafeteria', 'pasteleria', 'jugueteria', 'dulceria', 'heladeria', 'artesanias', 'galeria', 'bicis', 'maderera', 'hotel', 'abarrotes', 'farmacia', 'panaderia'],
];
/** A little of each town in its names (picked now and then instead of a pool name). */
const TOWN_TAG = ['del Pueblo', 'del Mirador', 'del Malecón', 'del Centro', 'de los Pinos', 'del Lago'];

/** Small deterministic hash → [0, 1). */
function hash(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export interface NamedPlace { name: string; biz?: Biz }

/** Gives every place its own name and look. `places`: name + town (0–5, -1 = none) + position (the seed). Civic and
 *  special places (el Faro, la Salida…) keep their names; kinds get a proper name; 'el Local N' gets a kind of its
 *  town first. Names are unique. */
export function nameBusinesses(places: { name: string; town: number; x: number; z: number; ctx?: string }[]): NamedPlace[] {
  const used = new Set(places.map((p) => p.name));
  const kindsLeft = TOWN_KINDS.map((l) => l.slice());
  const usedKinds = new Set<string>();
  for (const p of places) if (BY_NAME[p.name]) usedKinds.add(`${p.town}:${BY_NAME[p.name]}`);
  const poolAt = new Map<string, number>();
  return places.map((p) => {
    const seed = Math.round(p.x * 7.3) * 31337 + Math.round(p.z * 3.1);
    const civic = CIVIC[p.name];
    if (civic) return { name: p.name, biz: { type: p.name, icon: civic[0], main: civic[1], accent: civic[2], civic: civic[3], town: p.town } };
    let kind = BY_NAME[p.name];
    if (!kind && /^el Local \d+$/.test(p.name)) {
      const t = p.town >= 0 ? p.town : Math.floor(hash(seed) * 6);
      const list = kindsLeft[t];
      // the town's next kind it has none of yet; when all are there, any of them again
      let i = list.findIndex((k) => !usedKinds.has(`${t}:${k}`));
      if (i < 0) i = Math.floor(hash(seed + 1) * list.length);
      kind = list[i];
      usedKinds.add(`${t}:${kind}`);
    }
    // off the street (stadium, park, island, pier, bridge): a kind that makes sense there, varied by place
    const ctxList = p.ctx ? CTX_KINDS[p.ctx] : undefined;
    if (ctxList && (kind || /^el Local \d+$/.test(p.name)) && !ctxList.includes(kind ?? '')) {
      const taken = ctxList.filter((k) => !usedKinds.has(`ctx:${p.ctx}:${k}`));
      kind = (taken.length ? taken : ctxList)[Math.floor(hash(seed + 11) * (taken.length || ctxList.length))];
      usedKinds.add(`ctx:${p.ctx}:${kind}`);
    }
    if (!kind) return { name: p.name }; // a special or civic place with no look of its own
    const [type, icon, main, accent, pool] = K[kind];
    used.delete(p.name);
    const ch = CHAINS[kind];
    let name = '';
    if (ch && hash(seed + 7) < ch[3]) {
      name = kind === 'minisuper' ? `el ${ch[0]}` : `${type} ${ch[0]}`;
      if (used.has(name)) name = '';
      else {
        used.add(name);
        return { name, biz: { type, icon, main: ch[1], accent: ch[2], chain: ch[0], town: p.town } };
      }
    }
    const list = POOL[pool] ?? [];
    const start = (poolAt.get(pool) ?? Math.floor(hash(seed + 3) * list.length)) % Math.max(1, list.length);
    for (let k = 0; k < list.length && !name; k++) {
      const cand = `${type} ${list[(start + k) % list.length]}`;
      if (!used.has(cand)) (name = cand), poolAt.set(pool, start + k + 1);
    }
    if (!name && p.town >= 0) name = `${type} ${TOWN_TAG[p.town]}`;
    if (!name || used.has(name)) name = `${type} ${list[0] ?? ''} ${['II', 'III', 'IV', 'V'][Math.floor(hash(seed + 5) * 4)]}`.replace(/\s+/g, ' ');
    let n = 2;
    while (used.has(name)) name = `${type} ${list[0] ?? ''} ${n++}`.replace(/\s+/g, ' ');
    used.add(name);
    return { name, biz: { type, icon, main, accent, town: p.town } };
  });
}
