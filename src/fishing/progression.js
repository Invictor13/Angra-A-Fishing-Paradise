import { species } from './species.js';
import {
  DEFAULT_EQUIPMENT,
  DEFAULT_LOADOUTS,
  computeEquipmentStats,
} from './equipment.js';
import {
  LEGACY_MOD_TO_SKILL,
  buySkill,
  computeSkillBonuses,
  skillLevel,
  spentSkillPoints,
  totalSkillPointsMax,
} from './skills.js';

export const upgrades = [
  { id: 'tank', name: 'Cilindro', values: [150, 195, 240], unit: 's de ar' },
  { id: 'fins', name: 'Nadadeiras', values: [100, 115, 130], unit: '% de velocidade' },
  { id: 'light', name: 'Lanterna', values: [100, 140, 185], unit: '% de intensidade' },
];

export function migrateRecords(records) {
  if (!records || typeof records !== 'object') return records;
  if (!records.skills || typeof records.skills !== 'object') {
    records.skills = {};
    for (const [modId, skillId] of Object.entries(LEGACY_MOD_TO_SKILL)) {
      const legacyTier = Math.max(0, Math.min(2, Math.floor(Number(records.mods?.[modId] ?? 0))));
      if (legacyTier > 0) records.skills[skillId] = legacyTier;
    }
  }
  if (!records.equipment || typeof records.equipment !== 'object') {
    records.equipment = { ...DEFAULT_EQUIPMENT };
  } else {
    for (const [slotId, itemId] of Object.entries(DEFAULT_EQUIPMENT)) {
      if (!(slotId in records.equipment)) records.equipment[slotId] = itemId;
    }
  }
  if (!records.loadouts || typeof records.loadouts !== 'object') {
    records.loadouts = structuredClone(DEFAULT_LOADOUTS);
  }
  if (!records.setup || typeof records.setup !== 'object') {
    records.setup = { bait: 0, line: 0, reel: 0 };
  }
  return records;
}

export function progress(records) {
  migrateRecords(records);
  let catches = 0, known = 0, bonus = 0;
  for (const fish of species) {
    const count = records[fish.id]?.count ?? 0;
    catches += count;
    if (count) {
      known++;
      bonus += fish.rarity === 'Lendário' ? 50 : fish.rarity ? 25 : 10;
    }
  }
  const xp = catches * 10 + bonus + (records.discoveries?.length ?? 0) * 5 + Math.min(records.photos ?? 0, 10) * 3;
  const sold = records.villageSales ?? 0;
  const points = Math.floor(xp / 30) + Math.floor(sold / 5);
  const spent = spentSkillPoints(records);
  const maxSpendable = totalSkillPointsMax();
  const canSell = points < maxSpendable;
  return {
    catches,
    known,
    xp,
    level: 1 + Math.floor(xp / 30),
    points,
    spent,
    available: Math.max(0, points - spent),
    canSell,
    sold,
  };
}

export function sellFish(records, id) {
  if (!species.some(f => f.id === id) || !(records[id]?.kept > 0) || !progress(records).canSell) return false;
  records[id].kept--;
  records.villageSales = (records.villageSales ?? 0) + 1;
  return true;
}

export function improve(records, id) {
  migrateRecords(records);
  const spec = upgrades.find(u => u.id === id);
  const mappedSkill = LEGACY_MOD_TO_SKILL[id];
  const tier = records.mods?.[id] ?? (mappedSkill ? Math.min(2, skillLevel(records, mappedSkill)) : 0);
  const stats = progress(records);
  if (!spec || tier >= spec.values.length - 1 || stats.available < 1) return false;
  records.mods ??= {};
  records.mods[id] = tier + 1;
  if (mappedSkill && skillLevel(records, mappedSkill) < tier + 1) {
    buySkill(records, mappedSkill, stats.available);
  }
  return true;
}

export function computeAttributes(records, previewEquipment = null, previewSetup = null) {
  migrateRecords(records);
  const eq = computeEquipmentStats(previewEquipment ?? records.equipment, previewSetup ?? records.setup);
  const sk = computeSkillBonuses(records);
  return {
    reach: Number((eq.reach + sk.reachBonus).toFixed(2)),
    lineLoad: Number((eq.lineLoad * sk.loadFactor).toFixed(3)),
    lineReserve: eq.lineReserve,
    lureAttraction: Number((eq.lureAttraction + sk.attractionBonus).toFixed(3)),
    reelSpeed: eq.reelSpeed,
    biteWindowBonus: Number((eq.biteWindowBonus + sk.windowBonus).toFixed(2)),
    biteSpeedFactor: Number(sk.biteSpeedFactor.toFixed(3)),
    nightBonus: Number(sk.nightBonus.toFixed(2)),
    airCapacity: Math.round(eq.airCapacity + sk.airBonus),
    airEfficiency: Number(sk.airEfficiency.toFixed(3)),
    finSpeed: Number((eq.finSpeed + sk.finSpeedBonus).toFixed(3)),
    lightStrength: Number((eq.lightStrength + sk.lightBonus).toFixed(3)),
    boatSpeedScale: Number(sk.boatSpeedScale.toFixed(3)),
    boatStability: Number(sk.boatStability.toFixed(3)),
    boatTurnScale: Number(sk.boatTurnScale.toFixed(3)),
    climateAffinity: Number(sk.climateAffinity.toFixed(3)),
  };
}

export function addCatch(records, fish, location) {
  const r = records[fish.id] ??= { count: 0, first: location };
  r.count++;
  r.kept = (r.kept ?? 0) + 1;
  if (fish.kilograms > (r.best ?? 0)) {
    r.best = fish.kilograms;
    r.recordAt = location;
  }
  if (fish.cm > (r.longest ?? 0)) {
    r.longest = fish.cm;
    r.longestAt = location;
  }
}
