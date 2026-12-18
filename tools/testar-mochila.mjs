import assert from 'node:assert/strict';
import {
  DEFAULT_EQUIPMENT,
  EQUIPMENT_ITEMS,
  EQUIPMENT_SLOTS,
  applyLoadout,
  equipItem,
  isItemUnlocked,
  saveLoadout,
  unequipSlot,
} from '../src/fishing/equipment.js';
import {
  SKILL_BRANCHES,
  SKILL_NODES,
  buySkill,
  canBuySkill,
  resetSkills,
  skillLevel,
  totalSkillPointsMax,
} from '../src/fishing/skills.js';
import {
  computeAttributes,
  migrateRecords,
  progress,
  sellFish,
} from '../src/fishing/progression.js';

// 1. Migração de save legado (mods + setup -> skills + equipment + loadouts)
const legacy = {
  Carapau: { count: 12, kept: 10, best: 0.72, first: 'Bonfim', recordAt: 'Bonfim' },
  Sargo: { count: 8, kept: 6, best: 1.1, first: 'Recife', recordAt: 'Recife' },
  discoveries: ['Igrejinha da Bonfim', 'Recife de referência'],
  mods: { tank: 2, fins: 1, light: 2 },
  setup: { bait: 2, line: 1, reel: 1 },
};
migrateRecords(legacy);
assert.equal(legacy.skills.apnea, 2);
assert.equal(legacy.skills.fin_thrust, 1);
assert.equal(legacy.skills.torch_focus, 2);
assert.equal(legacy.setup.bait, 2);
assert.equal(legacy.setup.line, 1);
assert.equal(legacy.setup.reel, 1);
assert.deepEqual(legacy.equipment, DEFAULT_EQUIPMENT);
const legacyStats = progress(legacy);
assert.equal(legacyStats.spent, 5);
assert(legacyStats.available >= 2);
assert(legacyStats.canSell, 'Venda na vila não deve travar acima de 6 pontos');

// 2. Equipar / desequipar no Paper Doll + cálculo de atributos
assert.equal(EQUIPMENT_SLOTS.length, 8);
const baseAttr = computeAttributes(legacy);
assert(equipItem(legacy, 'back', 'tank_double', legacyStats));
assert(equipItem(legacy, 'feet', 'fins_long', legacyStats));
assert(equipItem(legacy, 'hands', 'rod_fiber', legacyStats));
assert(equipItem(legacy, 'head', 'mask_panoramic', legacyStats));
assert(equipItem(legacy, 'accessory', 'light_halogen', legacyStats));
const upgradedAttr = computeAttributes(legacy);
assert(upgradedAttr.airCapacity > baseAttr.airCapacity);
assert(upgradedAttr.finSpeed > baseAttr.finSpeed);
assert(upgradedAttr.reach > baseAttr.reach);
assert(upgradedAttr.lightStrength > baseAttr.lightStrength);
assert(upgradedAttr.lineLoad < baseAttr.lineLoad);

// Item bloqueado não pode ser equipado antes do requisito
const fresh = {};
const freshStats = progress(fresh);
const carbonRod = EQUIPMENT_ITEMS.find(i => i.id === 'rod_carbon');
assert(!isItemUnlocked(carbonRod, fresh, freshStats));
assert(!equipItem(fresh, 'hands', 'rod_carbon', freshStats));

// Desequipar slot
assert(unequipSlot(legacy, 'head'));
assert.equal(legacy.equipment.head, null);
const withoutMask = computeAttributes(legacy);
assert(withoutMask.airCapacity < upgradedAttr.airCapacity);

// 3. Salvar e aplicar loadout
assert(equipItem(legacy, 'head', 'cap_bonfim', legacyStats));
legacy.setup = { bait: 3, line: 0, reel: 1 };
assert(saveLoadout(legacy, 'night'));
assert(applyLoadout(legacy, 'pier', legacyStats));
assert.equal(legacy.equipment.hands, 'rod_bamboo');
assert.equal(legacy.setup.bait, 1);
assert(applyLoadout(legacy, 'night', legacyStats));
assert.equal(legacy.equipment.head, 'cap_bonfim');
assert.equal(legacy.setup.bait, 3);

// 4. Árvore de Skills (3 ramos, pré-requisitos, multi-nível, navegação e reset gratuito)
assert.equal(SKILL_BRANCHES.length, 3);
assert(totalSkillPointsMax() >= 50);

// Pré-requisito bloqueia nó filho antes do nó raiz
const skillSave = { DouradoMar: { count: 25, kept: 25, best: 9.5 }, Fantasma: { count: 10, kept: 10, best: 14 } };
let sStats = progress(skillSave);
assert(sStats.available >= 12);
assert(!canBuySkill(skillSave, 'wave_stability', sStats.available));
assert(!buySkill(skillSave, 'wave_stability', sStats.available));

// Compra raiz de Navegação e desbloqueia filhos
assert(buySkill(skillSave, 'cruise_speed', sStats.available));
sStats = progress(skillSave);
assert(canBuySkill(skillSave, 'wave_stability', sStats.available));
assert(buySkill(skillSave, 'wave_stability', sStats.available));
sStats = progress(skillSave);
assert(buySkill(skillSave, 'weather_forecast', sStats.available));
sStats = progress(skillSave);
assert(canBuySkill(skillSave, 'chart_mastery', sStats.available));
assert(buySkill(skillSave, 'chart_mastery', sStats.available));

// Múltiplos níveis em Pesca
sStats = progress(skillSave);
for (let i = 0; i < 3; i++) {
  assert(buySkill(skillSave, 'long_cast', progress(skillSave).available));
}
assert.equal(skillLevel(skillSave, 'long_cast'), 3);

const navAttr = computeAttributes(skillSave);
assert(navAttr.boatSpeedScale > 1);
assert(navAttr.boatStability < 1);
assert(navAttr.boatTurnScale > 1);
assert(navAttr.climateAffinity > 0);
assert.equal(navAttr.reach, 17.2);

// Reset gratuito devolve 100% dos pontos
const pointsBeforeReset = progress(skillSave).points;
assert(progress(skillSave).spent > 0);
assert(resetSkills(skillSave));
assert.equal(progress(skillSave).spent, 0);
assert.equal(progress(skillSave).available, pointsBeforeReset);

// Venda de peixe funciona mesmo acima de 6 pontos acumulados
const keptBefore = skillSave.DouradoMar.kept;
assert(progress(skillSave).points >= 6);
assert(sellFish(skillSave, 'DouradoMar'));
assert.equal(skillSave.DouradoMar.kept, keptBefore - 1);

console.log('Fase 1 (Equipamento, Loadouts, Skills, Migração e Venda) OK');
