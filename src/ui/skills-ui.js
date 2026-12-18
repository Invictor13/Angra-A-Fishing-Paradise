import {
  SKILL_BRANCHES,
  SKILL_NODES,
  buySkill,
  canBuySkill,
  findSkill,
  hasPrerequisites,
  resetSkills,
  skillLevel,
  totalSkillPointsMax,
} from '../fishing/skills.js';
import { progress } from '../fishing/progression.js';

function nodeCoords(node) {
  // Coordinates in 0..100 SVG space, rising from bottom (row 0 at y=78 up to row 2 at y=18)
  const x = 50 + node.pos.col * 36;
  const y = 78 - node.pos.row * 29;
  return { x, y };
}

function skillIconSvg(id) {
  const paths = {
    long_cast: '<path d="M8 30L30 8"/><path d="M22 8h8v8"/>',
    school_read: '<path d="M6 20c5-7 13-7 18 0-5 7-13 7-18 0z"/><path d="M24 20l6-4v8z"/>',
    quick_hook: '<path d="M22 8v16a5 5 0 1 1-10 0v-2"/><path d="M18 12l4-4 4 4"/>',
    night_fishing: '<path d="M25 24A10 10 0 0 1 16 9a10 10 0 1 0 13 13z"/>',
    live_bait: '<circle cx="20" cy="20" r="8"/><path d="M28 20h6M6 20h6M20 6v6M20 28v6"/>',
    apnea: '<path d="M14 10v18a6 6 0 0 0 12 0V10"/><path d="M17 7h6"/>',
    fin_thrust: '<path d="M12 10h6l4 20H8z"/><path d="M22 10h6l4 20H18z"/>',
    torch_focus: '<path d="M9 24l11-11 5 5-11 11z"/><path d="M24 11l8-3-3 8"/>',
    deep_endurance: '<path d="M20 7l10 5v8c0 7-4 11-10 13-6-2-10-6-10-13v-8z"/>',
    cruise_speed: '<path d="M8 24h20l4-6H12z"/><path d="M18 18V9l9 6z"/>',
    wave_stability: '<path d="M6 22c4-4 8 4 12 0s8 4 12 0"/><path d="M6 28c4-4 8 4 12 0s8 4 12 0"/>',
    weather_forecast: '<circle cx="16" cy="16" r="5"/><path d="M16 7v2M16 23v2M7 16h2M23 16h2M14 27h14a4 4 0 0 0 0-8 6 6 0 0 0-11-2"/>',
    chart_mastery: '<circle cx="20" cy="20" r="11"/><path d="M20 12l3 8-8 3 3-8z"/>',
  };
  return `<svg viewBox="0 0 40 40" aria-hidden="true">${paths[id] ?? '<circle cx="20" cy="20" r="8"/>'}</svg>`;
}

function formatTierValue(node, level) {
  const val = node.tierValues[level] ?? 0;
  if (node.unit.includes('alcance') || node.unit.includes('janela')) return `+${val.toFixed(node.unit.includes('janela') ? 2 : 0).replace('.', ',')} ${node.unit}`;
  if (val < 1 && val > 0) return `+${Math.round(val * 100)}% ${node.unit}`;
  return `+${Math.round(val)} ${node.unit}`;
}

export class SkillsUI {
  constructor(journal) {
    this.journal = journal;
    this.selectedId = 'long_cast';
  }

  render() {
    const host = document.getElementById('bag-skills');
    if (!host) return;
    const records = this.journal.records;
    const stats = progress(records);
    host.replaceChildren();

    // Top bar: points + free reset
    const top = document.createElement('div');
    top.className = 'skills-topbar';
    const pointsInfo = document.createElement('div');
    pointsInfo.className = 'skills-points-pill';
    pointsInfo.innerHTML = `<strong>${stats.available}</strong> <span>pontos disponíveis</span> <small>· Nível ${stats.level} · ${stats.spent}/${totalSkillPointsMax()} investidos</small>`;
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'skills-reset-btn';
    resetBtn.textContent = 'Resetar skills (Grátis)';
    resetBtn.disabled = stats.spent === 0;
    resetBtn.onclick = () => {
      resetSkills(records);
      this.journal.applyMods();
      this.journal.save();
      this.render();
    };
    top.append(pointsInfo, resetBtn);
    host.append(top);

    // 3-branch tree grid
    const tree = document.createElement('div');
    tree.className = 'skills-tree-grid';

    for (const branch of SKILL_BRANCHES) {
      const col = document.createElement('div');
      col.className = 'skill-branch';
      col.style.setProperty('--branch-color', branch.color);

      const head = document.createElement('div');
      head.className = 'skill-branch-head';
      const nodes = SKILL_NODES.filter(n => n.branch === branch.id);
      const branchPts = nodes.reduce((s, n) => s + skillLevel(records, n.id), 0);
      head.innerHTML = `<strong>${branch.name}</strong><span class="branch-pts">${branchPts}</span>`;

      const canvas = document.createElement('div');
      canvas.className = 'skill-branch-canvas';

      // SVG connector lines rising from base stem through prerequisites
      const svgLines = [];
      const rootNode = nodes.find(n => n.requires.length === 0);
      if (rootNode) {
        const rp = nodeCoords(rootNode);
        const rootActive = skillLevel(records, rootNode.id) > 0;
        svgLines.push(`<line x1="50" y1="100" x2="${rp.x}" y2="${rp.y}" class="skill-stem ${rootActive ? 'is-lit' : ''}" />`);
      }
      for (const node of nodes) {
        const np = nodeCoords(node);
        for (const reqId of node.requires) {
          const parent = findSkill(reqId);
          if (!parent) continue;
          const pp = nodeCoords(parent);
          const lit = skillLevel(records, reqId) > 0 && skillLevel(records, node.id) > 0;
          const ready = skillLevel(records, reqId) > 0;
          svgLines.push(`<line x1="${pp.x}" y1="${pp.y}" x2="${np.x}" y2="${np.y}" class="skill-link ${lit ? 'is-lit' : ready ? 'is-open' : ''}" />`);
        }
      }
      canvas.innerHTML = `<svg class="skill-lines-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${svgLines.join('')}</svg>`;

      for (const node of nodes) {
        const lvl = skillLevel(records, node.id);
        const reqMet = hasPrerequisites(records, node.id);
        const maxed = lvl >= node.maxLevel;
        const canBuy = canBuySkill(records, node.id, stats.available);
        const { x, y } = nodeCoords(node);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'skill-node'
          + (maxed ? ' is-maxed' : lvl > 0 ? ' is-active' : reqMet ? ' is-available' : ' is-locked')
          + (this.selectedId === node.id ? ' is-selected' : '');
        btn.style.left = x + '%';
        btn.style.top = y + '%';
        btn.dataset.skill = node.id;
        btn.setAttribute('aria-label', `${node.name} (${lvl}/${node.maxLevel})`);
        btn.innerHTML = `
          <span class="skill-node-icon">${skillIconSvg(node.id)}</span>
          <span class="skill-node-tier">${lvl}/${node.maxLevel}</span>
          ${reqMet ? '' : '<span class="skill-lock" aria-hidden="true">🔒</span>'}
        `;
        btn.onmouseenter = () => {
          if (this.selectedId !== node.id) {
            this.selectedId = node.id;
            this.renderInspector(host, records, stats);
          }
        };
        btn.onclick = () => {
          this.selectedId = node.id;
          if (canBuy && buySkill(records, node.id, stats.available)) {
            this.journal.applyMods();
            this.journal.save();
            this.render();
          } else {
            this.render();
          }
        };
        canvas.append(btn);
      }

      col.append(canvas, head);
      tree.append(col);
    }

    host.append(tree);

    const inspector = document.createElement('div');
    inspector.id = 'skill-inspector';
    inspector.className = 'skill-inspector';
    host.append(inspector);
    this.renderInspector(host, records, stats);
  }

  renderInspector(host, records, stats) {
    const box = host.querySelector('#skill-inspector');
    if (!box) return;
    const node = findSkill(this.selectedId) ?? SKILL_NODES[0];
    const branch = SKILL_BRANCHES.find(b => b.id === node.branch);
    const lvl = skillLevel(records, node.id);
    const reqMet = hasPrerequisites(records, node.id);
    const maxed = lvl >= node.maxLevel;
    const canBuy = canBuySkill(records, node.id, stats.available);

    const reqNames = node.requires.map(id => findSkill(id)?.name).filter(Boolean).join(' + ');
    const effectText = maxed
      ? `Atual: ${formatTierValue(node, lvl)} (Máximo)`
      : `Atual: ${lvl > 0 ? formatTierValue(node, lvl) : '0'} → Próximo: ${formatTierValue(node, lvl + 1)}`;

    box.replaceChildren();
    const info = document.createElement('div');
    info.className = 'skill-inspector-info';
    info.innerHTML = `
      <div class="skill-inspector-title">
        <span class="skill-branch-dot" style="background:${branch?.color ?? '#7ce0c3'}"></span>
        <strong>${node.name}</strong>
        <small>${lvl} / ${node.maxLevel}</small>
      </div>
      <small class="skill-inspector-desc">${node.desc} · ${effectText}${reqMet ? '' : ` · Requer: ${reqNames}`}</small>
    `;
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'skill-buy-btn';
    action.disabled = !canBuy;
    action.textContent = maxed ? 'Máximo' : !reqMet ? 'Bloqueado' : 'Melhorar · 1 pt';
    action.onclick = () => {
      if (buySkill(records, node.id, stats.available)) {
        this.journal.applyMods();
        this.journal.save();
        this.render();
      }
    };
    box.append(info, action);
  }
}
