export const SKILL_BRANCHES = [
  { id: 'fishing', name: 'Pesca', color: '#4ade80', desc: 'Alcance, atração e controle na briga' },
  { id: 'diving', name: 'Mergulho', color: '#38bdf8', desc: 'Fôlego, propulsão e iluminação submersa' },
  { id: 'navigation', name: 'Navegação', color: '#fbbf24', desc: 'Desempenho do barco, estabilidade e leitura do mar' },
];

export const SKILL_NODES = [
  // Ramo Pesca (21 pts máx)
  {
    id: 'long_cast',
    branch: 'fishing',
    name: 'Arremesso Longo',
    desc: 'Amplia o alcance máximo da linha ao arremessar.',
    maxLevel: 5,
    requires: [],
    tierValues: [0, 1, 2, 3, 4, 5],
    unit: 'm de alcance',
    pos: { row: 0, col: 0 },
  },
  {
    id: 'school_read',
    branch: 'fishing',
    name: 'Leitura de Cardume',
    desc: 'Melhora a atração da isca em pontos com movimento.',
    maxLevel: 5,
    requires: ['long_cast'],
    tierValues: [0, 0.03, 0.06, 0.09, 0.12, 0.15],
    unit: 'de atração',
    pos: { row: 1, col: -0.6 },
  },
  {
    id: 'quick_hook',
    branch: 'fishing',
    name: 'Fisgada Rápida',
    desc: 'Aumenta a janela de reação para fisgar na mordida.',
    maxLevel: 3,
    requires: ['long_cast'],
    tierValues: [0, 0.12, 0.24, 0.36],
    unit: 's de janela',
    pos: { row: 1, col: 0.6 },
  },
  {
    id: 'night_fishing',
    branch: 'fishing',
    name: 'Pesca Noturna',
    desc: 'Eleva a atividade dos peixes ao entardecer e à noite.',
    maxLevel: 3,
    requires: ['quick_hook'],
    tierValues: [0, 0.14, 0.28, 0.42],
    unit: 'bônus noturno',
    pos: { row: 2, col: 0.6 },
  },
  {
    id: 'live_bait',
    branch: 'fishing',
    name: 'Isca Viva Avançada',
    desc: 'Reduz a tensão na linha e acelera o interesse do peixe.',
    maxLevel: 5,
    requires: ['school_read', 'quick_hook'],
    tierValues: [0, 0.04, 0.08, 0.12, 0.16, 0.20],
    unit: 'menos tensão',
    pos: { row: 2, col: -0.4 },
  },

  // Ramo Mergulho (18 pts máx)
  {
    id: 'apnea',
    branch: 'diving',
    name: 'Apneia',
    desc: 'Aumenta a autonomia total de ar durante o mergulho.',
    maxLevel: 5,
    requires: [],
    tierValues: [0, 45, 90, 120, 150, 180],
    unit: 's de ar',
    pos: { row: 0, col: 0 },
  },
  {
    id: 'fin_thrust',
    branch: 'diving',
    name: 'Nado Silencioso',
    desc: 'Aumenta a velocidade de deslocamento submerso.',
    maxLevel: 5,
    requires: ['apnea'],
    tierValues: [0, 0.15, 0.30, 0.42, 0.54, 0.65],
    unit: 'velocidade',
    pos: { row: 1, col: -0.6 },
  },
  {
    id: 'torch_focus',
    branch: 'diving',
    name: 'Foco Submerso',
    desc: 'Amplia a intensidade e alcance da lanterna submersa.',
    maxLevel: 3,
    requires: ['apnea'],
    tierValues: [0, 0.40, 0.85, 1.25],
    unit: 'intensidade',
    pos: { row: 1, col: 0.6 },
  },
  {
    id: 'deep_endurance',
    branch: 'diving',
    name: 'Resistência à Profundidade',
    desc: 'Reduz o consumo extra de ar ao nadar com agilidade.',
    maxLevel: 5,
    requires: ['fin_thrust', 'torch_focus'],
    tierValues: [0, 0.06, 0.12, 0.18, 0.24, 0.30],
    unit: 'economia de ar',
    pos: { row: 2, col: 0 },
  },

  // Ramo Navegação (18 pts máx)
  {
    id: 'cruise_speed',
    branch: 'navigation',
    name: 'Velocidade de Cruzeiro',
    desc: 'Aumenta a velocidade de cruzeiro do barco.',
    maxLevel: 5,
    requires: [],
    tierValues: [0, 0.06, 0.12, 0.18, 0.24, 0.30],
    unit: 'velocidade barco',
    pos: { row: 0, col: 0 },
  },
  {
    id: 'wave_stability',
    branch: 'navigation',
    name: 'Estabilidade em Mar Agitado',
    desc: 'Amortece a inclinação e rolagem do casco nas ondas.',
    maxLevel: 3,
    requires: ['cruise_speed'],
    tierValues: [0, 0.16, 0.32, 0.48],
    unit: 'estabilidade',
    pos: { row: 1, col: -0.6 },
  },
  {
    id: 'weather_forecast',
    branch: 'navigation',
    name: 'Previsão de Clima',
    desc: 'Potencializa o aproveitamento climático na pesca e leitura do mar.',
    maxLevel: 5,
    requires: ['cruise_speed'],
    tierValues: [0, 0.04, 0.08, 0.12, 0.16, 0.20],
    unit: 'afinidade clima',
    pos: { row: 1, col: 0.6 },
  },
  {
    id: 'chart_mastery',
    branch: 'navigation',
    name: 'Leitura de Maré e Cardume',
    desc: 'Melhora a resposta do leme e a atração em águas abertas.',
    maxLevel: 5,
    requires: ['wave_stability', 'weather_forecast'],
    tierValues: [0, 0.05, 0.10, 0.15, 0.20, 0.25],
    unit: 'leme e leitura',
    pos: { row: 2, col: 0 },
  },
];

export const LEGACY_MOD_TO_SKILL = {
  tank: 'apnea',
  fins: 'fin_thrust',
  light: 'torch_focus',
};

export function findSkill(skillId) {
  return SKILL_NODES.find(node => node.id === skillId) ?? null;
}

export function totalSkillPointsMax() {
  return SKILL_NODES.reduce((sum, node) => sum + node.maxLevel, 0);
}

export function skillLevel(records, skillId) {
  const node = findSkill(skillId);
  if (!node) return 0;
  const raw = Number(records?.skills?.[skillId] ?? 0);
  return Math.max(0, Math.min(node.maxLevel, Math.floor(raw)));
}

export function spentSkillPoints(records) {
  return SKILL_NODES.reduce((sum, node) => sum + skillLevel(records, node.id), 0);
}

export function hasPrerequisites(records, skillId) {
  const node = findSkill(skillId);
  if (!node) return false;
  return node.requires.every(reqId => skillLevel(records, reqId) >= 1);
}

export function canBuySkill(records, skillId, availablePoints) {
  const node = findSkill(skillId);
  if (!node) return false;
  if (availablePoints < 1) return false;
  if (skillLevel(records, skillId) >= node.maxLevel) return false;
  return hasPrerequisites(records, skillId);
}

export function buySkill(records, skillId, availablePoints) {
  if (!canBuySkill(records, skillId, availablePoints)) return false;
  records.skills ??= {};
  const next = skillLevel(records, skillId) + 1;
  records.skills[skillId] = next;
  // Keep legacy mods field synchronized when within legacy tier bounds (0..2).
  for (const [modId, mappedSkill] of Object.entries(LEGACY_MOD_TO_SKILL)) {
    if (mappedSkill === skillId) {
      records.mods ??= {};
      records.mods[modId] = Math.min(2, next);
    }
  }
  return true;
}

export function resetSkills(records) {
  records.skills = {};
  records.mods = {};
  return true;
}

export function computeSkillBonuses(records) {
  const val = id => {
    const node = findSkill(id);
    if (!node) return 0;
    return node.tierValues[skillLevel(records, id)] ?? 0;
  };
  const liveLevel = skillLevel(records, 'live_bait');
  const chartLevel = skillLevel(records, 'chart_mastery');
  return {
    reachBonus: val('long_cast'),
    attractionBonus: val('school_read') + liveLevel * 0.015 + chartLevel * 0.02,
    windowBonus: val('quick_hook'),
    nightBonus: val('night_fishing'),
    loadFactor: 1 - val('live_bait'),
    biteSpeedFactor: 1 - liveLevel * 0.04,
    airBonus: val('apnea'),
    finSpeedBonus: val('fin_thrust'),
    lightBonus: val('torch_focus'),
    airEfficiency: 1 - val('deep_endurance'),
    boatSpeedScale: 1 + val('cruise_speed'),
    boatStability: 1 - val('wave_stability'),
    climateAffinity: val('weather_forecast'),
    boatTurnScale: 1 + val('chart_mastery'),
  };
}
