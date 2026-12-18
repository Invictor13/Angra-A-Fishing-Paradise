import { baits, lines, reels } from './tackle.js';

export const EQUIPMENT_SLOTS = [
  { id: 'head', label: 'Cabeça', side: 'left', emptyLabel: 'Sem proteção' },
  { id: 'face', label: 'Rosto', side: 'right', emptyLabel: 'Sem visor' },
  { id: 'torso', label: 'Torso', side: 'left', emptyLabel: 'Sem veste' },
  { id: 'back', label: 'Costas', side: 'right', emptyLabel: 'Sem cilindro' },
  { id: 'waist', label: 'Cintura', side: 'left', emptyLabel: 'Sem cinto' },
  { id: 'hands', label: 'Mãos', side: 'left', emptyLabel: 'Sem vara' },
  { id: 'feet', label: 'Pés', side: 'right', emptyLabel: 'Sem nadadeira' },
  { id: 'accessory', label: 'Acessórios', side: 'right', emptyLabel: 'Sem acessório' },
];

export const EQUIPMENT_ITEMS = [
  // Cabeça
  { id: 'mask_basic', slot: 'head', name: 'Máscara Básica', rarity: 'Comum', desc: 'Vedação simples para mergulhos rasos.', stats: { airBonus: 0 } },
  { id: 'mask_panoramic', slot: 'head', name: 'Máscara Panorâmica', rarity: 'Raro', desc: 'Menor arrasto e melhor conforto respiratório.', unlock: { catches: 2 }, stats: { airBonus: 20, finSpeedBonus: 0.04 } },
  { id: 'hat_straw', slot: 'head', name: 'Chapéu de Palha', rarity: 'Comum', desc: 'Sombra leve para pescar sob sol forte.', stats: { attractionBonus: 0.02 } },
  { id: 'cap_bonfim', slot: 'head', name: 'Boné da Bonfim', rarity: 'Raro', desc: 'Reduz reflexo na água e melhora a mira.', unlock: { catches: 3 }, stats: { attractionBonus: 0.04, reachBonus: 0.5 } },

  // Rosto
  { id: 'snorkel_basic', slot: 'face', name: 'Snorkel Simples', rarity: 'Comum', desc: 'Tubo clássico para respiração na superfície.', stats: { airBonus: 0 } },
  { id: 'snorkel_dry', slot: 'face', name: 'Snorkel Seco', rarity: 'Raro', desc: 'Válvula seca que poupa fôlego na descida.', unlock: { catches: 4 }, stats: { airBonus: 18, finSpeedBonus: 0.03 } },
  { id: 'glasses_polarized', slot: 'face', name: 'Óculos Polarizados', rarity: 'Raro', desc: 'Destaca cardumes e melhora o tempo de fisgada.', unlock: { catches: 2 }, stats: { attractionBonus: 0.04, windowBonus: 0.06 } },

  // Torso
  { id: 'shirt_uv', slot: 'torso', name: 'Camisa UV', rarity: 'Comum', desc: 'Malha leve para pescar e nadar sem peso.', stats: {} },
  { id: 'vest_fishing', slot: 'torso', name: 'Colete de Pesca', rarity: 'Raro', desc: 'Bolsos táticos com reserva extra de linha.', unlock: { catches: 3 }, stats: { reachBonus: 0.8, reserveBonus: 1.5 } },
  { id: 'wetsuit_neo', slot: 'torso', name: 'Neoprene Angra', rarity: 'Lendário', desc: 'Isolamento hidrodinâmico de mergulho profundo.', unlock: { level: 5 }, stats: { airBonus: 25, finSpeedBonus: 0.08 } },

  // Costas
  { id: 'tank_std', slot: 'back', name: 'Cilindro Padrão', rarity: 'Comum', desc: 'Reserva confiável de 150 s de ar comprimido.', stats: { capacity: 150 } },
  { id: 'tank_double', slot: 'back', name: 'Cilindro Duplo', rarity: 'Raro', desc: 'Tanque duplo para explorações prolongadas.', unlock: { catches: 5, legacyMod: 'tank' }, stats: { capacity: 200 } },
  { id: 'pack_canvas', slot: 'back', name: 'Mochila de Lona', rarity: 'Comum', desc: 'Carrega reserva extra de linha para pesca costeira.', stats: { capacity: 120, reserveBonus: 2.0, reachBonus: 0.4 } },

  // Cintura
  { id: 'belt_web', slot: 'waist', name: 'Cinto de Lona', rarity: 'Comum', desc: 'Ajuste básico na cintura.', stats: { loadFactor: 1.0 } },
  { id: 'belt_ballast', slot: 'waist', name: 'Cinto de Lastro', rarity: 'Raro', desc: 'Equilibra a flutuabilidade e economiza fôlego.', unlock: { catches: 4 }, stats: { airBonus: 12, finSpeedBonus: 0.06 } },

  // Mãos (Vara)
  { id: 'rod_bamboo', slot: 'hands', name: 'Vara de Bambu', rarity: 'Comum', desc: 'Clássica da Bonfim, leve e equilibrada.', stats: { reachBonus: 0, loadFactor: 1.0, windowBonus: 0 } },
  { id: 'rod_fiber', slot: 'hands', name: 'Vara de Fibra', rarity: 'Raro', desc: 'Mais alcance de arremesso e menor tensão na linha.', unlock: { catches: 3 }, stats: { reachBonus: 2.2, loadFactor: 0.90, windowBonus: 0.12 } },
  { id: 'rod_carbon', slot: 'hands', name: 'Vara de Carbono', rarity: 'Lendário', desc: 'Ação rápida de alta performance para troféus.', unlock: { level: 6 }, stats: { reachBonus: 4.0, loadFactor: 0.82, windowBonus: 0.22 } },

  // Pés
  { id: 'fins_short', slot: 'feet', name: 'Nadadeira Curta', rarity: 'Comum', desc: 'Propulsão padrão para recifes rasos.', stats: { finSpeed: 1.0 } },
  { id: 'fins_long', slot: 'feet', name: 'Nadadeira Longa', rarity: 'Raro', desc: 'Impulso elevado para grandes travessias submersas.', unlock: { catches: 4, legacyMod: 'fins' }, stats: { finSpeed: 1.22 } },

  // Acessórios
  { id: 'light_common', slot: 'accessory', name: 'Lanterna Comum', rarity: 'Comum', desc: 'Feixe padrão para grutas e crepúsculo.', stats: { lightStrength: 1.0 } },
  { id: 'light_halogen', slot: 'accessory', name: 'Lanterna Halógena', rarity: 'Raro', desc: 'Iluminação intensa para fundos profundos e pesca noturna.', unlock: { catches: 5, legacyMod: 'light' }, stats: { lightStrength: 1.55 } },
  { id: 'dive_computer', slot: 'accessory', name: 'Relógio de Mergulho', rarity: 'Lendário', desc: 'Otimiza o ritmo respiratório e inclui luz auxiliar.', unlock: { level: 5 }, stats: { airBonus: 20, lightStrength: 1.30, finSpeedBonus: 0.05 } },
];

export const DEFAULT_EQUIPMENT = {
  head: 'mask_basic',
  face: 'snorkel_basic',
  torso: 'shirt_uv',
  back: 'tank_std',
  waist: 'belt_web',
  hands: 'rod_bamboo',
  feet: 'fins_short',
  accessory: 'light_common',
};

export const DEFAULT_LOADOUTS = {
  pier: {
    id: 'pier',
    name: 'Pesca no Píer',
    equipment: { ...DEFAULT_EQUIPMENT, head: 'hat_straw', torso: 'shirt_uv', back: 'pack_canvas', hands: 'rod_bamboo' },
    setup: { bait: 1, line: 0, reel: 0 },
  },
  dive: {
    id: 'dive',
    name: 'Mergulho Profundo',
    equipment: { ...DEFAULT_EQUIPMENT, head: 'mask_panoramic', face: 'snorkel_dry', torso: 'wetsuit_neo', back: 'tank_double', waist: 'belt_ballast', feet: 'fins_long', accessory: 'light_halogen' },
    setup: { bait: 0, line: 0, reel: 0 },
  },
  night: {
    id: 'night',
    name: 'Pesca Noturna',
    equipment: { ...DEFAULT_EQUIPMENT, head: 'cap_bonfim', face: 'glasses_polarized', torso: 'vest_fishing', hands: 'rod_fiber', accessory: 'light_halogen' },
    setup: { bait: 3, line: 1, reel: 1 },
  },
};

export function findItem(itemId) {
  return EQUIPMENT_ITEMS.find(item => item.id === itemId) ?? null;
}

export function itemsForSlot(slotId) {
  return EQUIPMENT_ITEMS.filter(item => item.slot === slotId);
}

export function isItemUnlocked(item, records, stats) {
  if (!item?.unlock) return true;
  const { catches, level, legacyMod } = item.unlock;
  if (legacyMod && (records?.mods?.[legacyMod] ?? 0) >= 1) return true;
  if (catches !== undefined && (stats?.catches ?? 0) >= catches) return true;
  if (level !== undefined && (stats?.level ?? 1) >= level) return true;
  return false;
}

export function equipItem(records, slotId, itemId, stats) {
  const validSlot = EQUIPMENT_SLOTS.some(s => s.id === slotId);
  if (!validSlot) return false;
  records.equipment ??= { ...DEFAULT_EQUIPMENT };
  if (itemId === null) {
    records.equipment[slotId] = null;
    return true;
  }
  const item = findItem(itemId);
  if (!item || item.slot !== slotId) return false;
  if (!isItemUnlocked(item, records, stats)) return false;
  records.equipment[slotId] = item.id;
  return true;
}

export function unequipSlot(records, slotId) {
  return equipItem(records, slotId, null);
}

export function saveLoadout(records, loadoutId) {
  if (!DEFAULT_LOADOUTS[loadoutId]) return false;
  records.loadouts ??= structuredClone(DEFAULT_LOADOUTS);
  const current = records.equipment ?? DEFAULT_EQUIPMENT;
  const setup = records.setup ?? {};
  records.loadouts[loadoutId] = {
    id: loadoutId,
    name: records.loadouts[loadoutId]?.name ?? DEFAULT_LOADOUTS[loadoutId].name,
    equipment: { ...current },
    setup: {
      bait: Number(setup.bait ?? 0),
      line: Number(setup.line ?? 0),
      reel: Number(setup.reel ?? 0),
    },
  };
  return true;
}

export function applyLoadout(records, loadoutId, stats) {
  const source = records.loadouts?.[loadoutId] ?? DEFAULT_LOADOUTS[loadoutId];
  if (!source) return false;
  records.equipment ??= { ...DEFAULT_EQUIPMENT };
  for (const slot of EQUIPMENT_SLOTS) {
    const candidate = findItem(source.equipment?.[slot.id]);
    if (candidate && candidate.slot === slot.id && isItemUnlocked(candidate, records, stats)) {
      records.equipment[slot.id] = candidate.id;
    } else if (!records.equipment[slot.id]) {
      records.equipment[slot.id] = DEFAULT_EQUIPMENT[slot.id];
    }
  }
  if (source.setup) {
    records.setup = {
      bait: baits[source.setup.bait] ? Number(source.setup.bait) : 0,
      line: lines[source.setup.line] ? Number(source.setup.line) : 0,
      reel: reels[source.setup.reel] ? Number(source.setup.reel) : 0,
    };
  }
  return true;
}

export function computeEquipmentStats(equipment = DEFAULT_EQUIPMENT, setup = {}) {
  const bait = baits[setup.bait] ?? baits[0];
  const line = lines[setup.line] ?? lines[0];
  const reel = reels[setup.reel] ?? reels[0];

  let reachBonus = 0;
  let reserveBonus = 0;
  let attractionBonus = 0;
  let windowBonus = 0;
  let loadFactor = 1;
  let airBonus = 0;
  let capacity = 0;
  let hasBackCapacity = false;
  let finSpeed = 1;
  let finSpeedBonus = 0;
  let lightStrength = 1;
  let hasAccessoryLight = false;

  for (const slot of EQUIPMENT_SLOTS) {
    const item = findItem(equipment?.[slot.id]);
    if (!item) continue;
    const s = item.stats ?? {};
    if (s.reachBonus) reachBonus += s.reachBonus;
    if (s.reserveBonus) reserveBonus += s.reserveBonus;
    if (s.attractionBonus) attractionBonus += s.attractionBonus;
    if (s.windowBonus) windowBonus += s.windowBonus;
    if (s.loadFactor !== undefined) loadFactor *= s.loadFactor;
    if (s.airBonus) airBonus += s.airBonus;
    if (s.capacity !== undefined && slot.id === 'back') {
      capacity = s.capacity;
      hasBackCapacity = true;
    }
    if (s.finSpeed !== undefined && slot.id === 'feet') finSpeed = s.finSpeed;
    if (s.finSpeedBonus) finSpeedBonus += s.finSpeedBonus;
    if (s.lightStrength !== undefined && slot.id === 'accessory') {
      lightStrength = Math.max(hasAccessoryLight ? lightStrength : 0, s.lightStrength);
      hasAccessoryLight = true;
    }
  }

  if (!hasBackCapacity) capacity = 120;
  if (!equipment?.feet) finSpeed = 0.92;
  if (!equipment?.accessory) lightStrength = 0.75;

  return {
    reach: Number((reel.reach + reachBonus).toFixed(2)),
    lineLoad: Number((line.load * loadFactor).toFixed(3)),
    lineReserve: Number((line.reserve + reserveBonus).toFixed(2)),
    lureAttraction: Number((line.attraction + attractionBonus).toFixed(3)),
    reelSpeed: reel.speed,
    biteWindowBonus: Number(windowBonus.toFixed(2)),
    airCapacity: Math.round(capacity + airBonus),
    finSpeed: Number((finSpeed + finSpeedBonus).toFixed(3)),
    lightStrength: Number(lightStrength.toFixed(3)),
    baitName: bait.name,
    lineName: line.name,
    reelName: reel.name,
  };
}
