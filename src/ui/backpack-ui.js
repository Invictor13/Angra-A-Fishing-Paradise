import {
  DEFAULT_LOADOUTS,
  EQUIPMENT_SLOTS,
  applyLoadout,
  equipItem,
  findItem,
  isItemUnlocked,
  itemsForSlot,
  saveLoadout,
  unequipSlot,
} from '../fishing/equipment.js';
import { computeAttributes, progress } from '../fishing/progression.js';

const RARITY_CLASS = {
  Comum: 'rarity-common',
  Raro: 'rarity-rare',
  Lendário: 'rarity-legendary',
};

export function rarityClass(rarity) {
  return RARITY_CLASS[rarity] ?? 'rarity-common';
}

function slotSilhouetteSvg(slotId) {
  const shapes = {
    head: '<path d="M10 18a10 10 0 0 1 20 0v3H10z"/><path d="M8 21h24v3H8z"/>',
    face: '<rect x="8" y="13" width="24" height="10" rx="5"/><path d="M29 18h4v9a3 3 0 0 1-3 3h-3"/>',
    torso: '<path d="M12 8l4-3h8l4 3 5 6-4 4-2-2v17H13V16l-2 2-4-4z"/>',
    back: '<rect x="11" y="9" width="8" height="22" rx="4"/><rect x="21" y="9" width="8" height="22" rx="4"/><path d="M13 7h14v3H13z"/>',
    waist: '<rect x="7" y="15" width="26" height="8" rx="2"/><rect x="16" y="14" width="8" height="10" rx="1"/>',
    hands: '<path d="M11 32L29 8"/><circle cx="14" cy="28" r="3.5"/><path d="M27 11l4-2"/>',
    feet: '<path d="M12 8h6l3 22H9z"/><path d="M22 8h6l3 22H19z"/>',
    accessory: '<path d="M11 22l12-10 5 5-12 10z"/><path d="M25 10l6-3-3 6z"/>',
  };
  return `<svg class="slot-silhouette" viewBox="0 0 40 40" aria-hidden="true">${shapes[slotId] ?? ''}</svg>`;
}

function itemIconSvg(item) {
  if (!item) return '';
  const slot = item.slot;
  const color = item.rarity === 'Lendário' ? '#fbbf24' : item.rarity === 'Raro' ? '#67e8f9' : '#c6e5dd';
  return `<svg class="slot-item-icon" viewBox="0 0 40 40" style="color:${color}" aria-hidden="true">${slotSilhouetteSvg(slot).replace('<svg class="slot-silhouette" viewBox="0 0 40 40" aria-hidden="true">', '').replace('</svg>', '')}</svg>`;
}

function renderPaperDollSvg(eq) {
  const head = eq.head;
  const face = eq.face;
  const torso = eq.torso;
  const back = eq.back;
  const waist = eq.waist;
  const hands = eq.hands;
  const feet = eq.feet;
  const acc = eq.accessory;

  const torsoColor = torso === 'wetsuit_neo' ? '#172536' : torso === 'vest_fishing' ? '#5c6b45' : torso === 'shirt_uv' ? '#2c7a8c' : '#243c44';
  const rodColor = hands === 'rod_carbon' ? '#e5e7eb' : hands === 'rod_fiber' ? '#38bdf8' : '#d6a760';
  const finColor = feet === 'fins_long' ? '#0ea5e9' : '#4ecdc4';
  const beamOpacity = acc === 'light_halogen' ? '0.45' : acc === 'dive_computer' ? '0.28' : '0.18';

  return `
  <svg id="paper-doll-figure" class="paper-doll-svg" viewBox="0 0 220 340" role="img" aria-label="Pescador equipado">
    <defs>
      <radialGradient id="dollGlow" cx="50%" cy="42%" r="54%">
        <stop offset="0%" stop-color="rgba(124,224,195,0.22)"/>
        <stop offset="100%" stop-color="rgba(124,224,195,0)"/>
      </radialGradient>
      <linearGradient id="lightBeam" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="rgba(255,243,176,${beamOpacity})"/>
        <stop offset="100%" stop-color="rgba(255,243,176,0)"/>
      </linearGradient>
    </defs>
    <ellipse cx="110" cy="170" rx="88" ry="145" fill="url(#dollGlow)"/>

    <!-- Costas (Cilindro / Mochila) -->
    ${back === 'tank_double' ? `
      <rect x="76" y="96" width="16" height="68" rx="7" fill="#94a3b8" stroke="#e2e8f0" stroke-width="1.5"/>
      <rect x="128" y="96" width="16" height="68" rx="7" fill="#94a3b8" stroke="#e2e8f0" stroke-width="1.5"/>
      <rect x="80" y="90" width="60" height="8" rx="3" fill="#475569"/>
    ` : back === 'tank_std' ? `
      <rect x="124" y="98" width="20" height="66" rx="9" fill="#cbd5e1" stroke="#f8fafc" stroke-width="1.5"/>
      <rect x="129" y="91" width="10" height="9" rx="2" fill="#475569"/>
    ` : back === 'pack_canvas' ? `
      <rect x="74" y="102" width="72" height="64" rx="12" fill="#7c5d3b" stroke="#c8a87a" stroke-width="1.5"/>
    ` : ''}

    <!-- Corpo base (silhueta pescador) -->
    <circle cx="110" cy="56" r="21" fill="#d19a72"/>
    <rect x="102" y="75" width="16" height="14" rx="5" fill="#c58b62"/>
    <!-- Braços -->
    <path d="M77 95c-11 8-18 30-19 66h14c2-25 7-42 13-50z" fill="#d19a72"/>
    <path d="M143 95c11 8 18 30 19 66h-14c-2-25-7-42-13-50z" fill="#d19a72"/>
    <!-- Pernas -->
    <rect x="88" y="176" width="18" height="96" rx="8" fill="#1e3a4c"/>
    <rect x="114" y="176" width="18" height="96" rx="8" fill="#1e3a4c"/>

    <!-- Torso equipado -->
    <path d="M79 92c0-5 6-8 14-8h34c8 0 14 3 14 8l3 78c0 5-4 9-9 9H85c-5 0-9-4-9-9z" fill="${torsoColor}" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"/>
    ${torso === 'vest_fishing' ? `
      <rect x="86" y="122" width="18" height="22" rx="3" fill="#465233" stroke="#a3b18a" stroke-width="1"/>
      <rect x="116" y="122" width="18" height="22" rx="3" fill="#465233" stroke="#a3b18a" stroke-width="1"/>
    ` : torso === 'wetsuit_neo' ? `
      <path d="M110 85v94" stroke="#38bdf8" stroke-width="2" opacity="0.75"/>
      <path d="M82 104h56" stroke="#38bdf8" stroke-width="1.5" opacity="0.45"/>
    ` : ''}

    <!-- Cintura -->
    ${waist === 'belt_ballast' ? `
      <rect x="83" y="168" width="54" height="11" rx="3" fill="#1e293b" stroke="#64748b" stroke-width="1.2"/>
      <rect x="90" y="167" width="10" height="13" rx="2" fill="#94a3b8"/>
      <rect x="105" y="167" width="10" height="13" rx="2" fill="#94a3b8"/>
      <rect x="120" y="167" width="10" height="13" rx="2" fill="#94a3b8"/>
    ` : waist === 'belt_web' ? `
      <rect x="84" y="170" width="52" height="9" rx="2" fill="#6b4f35" stroke="#d4b483" stroke-width="1"/>
      <rect x="105" y="169" width="10" height="11" rx="1.5" fill="#e2c275"/>
    ` : ''}

    <!-- Cabeça -->
    ${head === 'hat_straw' ? `
      <ellipse cx="110" cy="41" rx="34" ry="7" fill="#e4c686" stroke="#9e7a3c" stroke-width="1.5"/>
      <path d="M90 40c2-14 38-14 40 0z" fill="#edd396" stroke="#9e7a3c" stroke-width="1.5"/>
      <rect x="90" y="36" width="40" height="4" fill="#9c4221"/>
    ` : head === 'cap_bonfim' ? `
      <path d="M89 48c0-15 42-15 42 0z" fill="#114b5f" stroke="#7ce0c3" stroke-width="1.2"/>
      <path d="M90 48h46c0 4-8 6-22 6H90z" fill="#0c3645"/>
    ` : (head === 'mask_basic' || head === 'mask_panoramic') ? `
      <rect x="88" y="45" width="44" height="15" rx="6" fill="rgba(56,189,248,0.35)" stroke="${head === 'mask_panoramic' ? '#fbbf24' : '#e2e8f0'}" stroke-width="2"/>
      ${head === 'mask_basic' ? '<line x1="110" y1="45" x2="110" y2="60" stroke="#e2e8f0" stroke-width="2"/>' : ''}
    ` : ''}

    <!-- Rosto -->
    ${face === 'glasses_polarized' ? `
      <rect x="92" y="49" width="15" height="9" rx="3" fill="#0f172a" stroke="#38bdf8" stroke-width="1.2"/>
      <rect x="113" y="49" width="15" height="9" rx="3" fill="#0f172a" stroke="#38bdf8" stroke-width="1.2"/>
      <line x1="107" y1="53" x2="113" y2="53" stroke="#38bdf8" stroke-width="1.5"/>
    ` : (face === 'snorkel_basic' || face === 'snorkel_dry') ? `
      <path d="M114 66h17v-32" fill="none" stroke="${face === 'snorkel_dry' ? '#fbbf24' : '#e2e8f0'}" stroke-width="4" stroke-linecap="round"/>
      ${face === 'snorkel_dry' ? '<rect x="128" y="29" width="6" height="7" rx="2" fill="#f97316"/>' : ''}
    ` : ''}

    <!-- Mãos (Vara de Pesca) -->
    ${hands ? `
      <line x1="64" y1="168" x2="40" y2="52" stroke="${rodColor}" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="62" cy="156" r="5" fill="#94a3b8" stroke="#e2e8f0" stroke-width="1"/>
      <line x1="40" y1="52" x2="34" y2="128" stroke="rgba(226,232,240,0.55)" stroke-width="1" stroke-dasharray="2 2"/>
    ` : ''}

    <!-- Acessório (Lanterna / Relógio) -->
    ${acc === 'dive_computer' ? `
      <rect x="148" y="152" width="12" height="10" rx="2" fill="#0f172a" stroke="#38bdf8" stroke-width="1.5"/>
    ` : acc ? `
      <polygon points="164,154 214,138 214,174 164,162" fill="url(#lightBeam)"/>
      <rect x="150" y="152" width="16" height="10" rx="3" fill="${acc === 'light_halogen' ? '#fbbf24' : '#94a3b8'}" stroke="#f8fafc" stroke-width="1"/>
    ` : ''}

    <!-- Pés (Nadadeiras) -->
    ${feet ? `
      <path d="M88 268h18l6 ${feet === 'fins_long' ? 42 : 26}H82z" fill="${finColor}" stroke="rgba(255,255,255,0.35)" stroke-width="1.2"/>
      <path d="M114 268h18l6 ${feet === 'fins_long' ? 42 : 26}h-30z" fill="${finColor}" stroke="rgba(255,255,255,0.35)" stroke-width="1.2"/>
    ` : `
      <ellipse cx="97" cy="274" rx="10" ry="5" fill="#c58b62"/>
      <ellipse cx="123" cy="274" rx="10" ry="5" fill="#c58b62"/>
    `}
  </svg>`;
}

function formatDiff(val, base, unit, higherIsBetter = true, digits = 0) {
  const diff = val - base;
  const fmt = n => (digits ? n.toFixed(digits).replace('.', ',') : String(Math.round(n)));
  if (Math.abs(diff) < 1e-4) return `<span class="attr-val">${fmt(val)} ${unit}</span>`;
  const better = higherIsBetter ? diff > 0 : diff < 0;
  const sign = diff > 0 ? '+' : '';
  return `<span class="attr-val">${fmt(val)} ${unit} <em class="${better ? 'attr-better' : 'attr-worse'}">(${sign}${fmt(diff)})</em></span>`;
}

export class BackpackGearUI {
  constructor(journal) {
    this.journal = journal;
    this.selectedSlot = 'hands';
    this.previewItemId = undefined;
    this.activeLoadout = null;
  }

  render() {
    const records = this.journal.records;
    const stats = progress(records);
    const eq = records.equipment ?? {};
    const setup = records.setup ?? {};

    const loadoutsBar = document.getElementById('bag-loadouts');
    if (loadoutsBar) {
      loadoutsBar.replaceChildren();
      for (const id of Object.keys(DEFAULT_LOADOUTS)) {
        const preset = records.loadouts?.[id] ?? DEFAULT_LOADOUTS[id];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'loadout-btn' + (this.activeLoadout === id ? ' is-active' : '');
        btn.textContent = preset.name;
        btn.onclick = () => {
          applyLoadout(records, id, stats);
          this.activeLoadout = id;
          this.previewItemId = undefined;
          this.journal.syncTackleSelects?.();
          this.journal.applyMods();
          this.journal.save();
          this.render();
        };
        loadoutsBar.append(btn);
      }
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'loadout-save-btn';
      saveBtn.textContent = 'Salvar loadout';
      saveBtn.title = 'Salva a configuração atual no preset selecionado';
      saveBtn.onclick = () => {
        const target = this.activeLoadout ?? 'pier';
        saveLoadout(records, target);
        this.activeLoadout = target;
        this.journal.save();
        const note = document.getElementById('backpack-save');
        if (note) note.textContent = `Loadout "${(records.loadouts?.[target] ?? DEFAULT_LOADOUTS[target]).name}" salvo`;
        this.render();
      };
      loadoutsBar.append(saveBtn);
    }

    const leftCol = document.getElementById('doll-slots-left');
    const rightCol = document.getElementById('doll-slots-right');
    const figureHost = document.getElementById('doll-figure');
    if (leftCol && rightCol && figureHost) {
      leftCol.replaceChildren();
      rightCol.replaceChildren();
      const previewEq = this.previewItemId !== undefined
        ? { ...eq, [this.selectedSlot]: this.previewItemId }
        : eq;
      figureHost.innerHTML = renderPaperDollSvg(previewEq);

      for (const slot of EQUIPMENT_SLOTS) {
        const item = findItem(eq[slot.id]);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'doll-slot-card ' + (item ? rarityClass(item.rarity) : 'is-empty') + (this.selectedSlot === slot.id ? ' is-selected' : '');
        card.dataset.slot = slot.id;
        card.innerHTML = `
          <span class="doll-slot-head">${slot.label}</span>
          <div class="doll-slot-visual">${item ? itemIconSvg(item) : slotSilhouetteSvg(slot.id)}</div>
          <strong class="doll-slot-name">${item ? item.name : slot.emptyLabel}</strong>
        `;
        card.onclick = () => {
          this.selectedSlot = slot.id;
          this.previewItemId = undefined;
          this.render();
        };
        (slot.side === 'left' ? leftCol : rightCol).append(card);
      }
    }

    // Slot picker + quick tackle (side-by-side when Mãos is selected)
    const picker = document.getElementById('slot-picker');
    const tackleBox = document.getElementById('tackle');
    const bottomRow = document.getElementById('gear-bottom-row');
    const isHands = this.selectedSlot === 'hands';
    if (tackleBox) tackleBox.hidden = !isHands;
    if (bottomRow) bottomRow.classList.toggle('has-tackle', isHands);
    if (picker) {
      const slotMeta = EQUIPMENT_SLOTS.find(s => s.id === this.selectedSlot);
      const currentId = eq[this.selectedSlot] ?? null;
      const items = itemsForSlot(this.selectedSlot);
      picker.replaceChildren();

      const header = document.createElement('div');
      header.className = 'picker-header';
      const title = document.createElement('strong');
      title.textContent = `Slot · ${slotMeta?.label ?? ''}`;
      header.append(title);
      if (currentId) {
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'picker-clear-btn';
        clearBtn.textContent = 'Desequipar';
        clearBtn.onmouseenter = () => { this.previewItemId = null; this.renderAttrsOnly(); };
        clearBtn.onmouseleave = () => { this.previewItemId = undefined; this.renderAttrsOnly(); };
        clearBtn.onclick = () => {
          unequipSlot(records, this.selectedSlot);
          this.previewItemId = undefined;
          this.journal.applyMods();
          this.journal.save();
          this.render();
        };
        header.append(clearBtn);
      }
      picker.append(header);

      const list = document.createElement('div');
      list.className = 'picker-list';
      for (const item of items) {
        const unlocked = isItemUnlocked(item, records, stats);
        const equipped = currentId === item.id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `picker-item ${rarityClass(item.rarity)}${equipped ? ' is-equipped' : ''}${unlocked ? '' : ' is-locked'}`;
        btn.disabled = !unlocked;
        const reqText = !unlocked
          ? (item.unlock?.level ? `Nível ${item.unlock.level}` : `${item.unlock?.catches ?? 0} capturas`)
          : item.rarity;
        btn.innerHTML = `
          <div class="picker-item-top"><strong>${item.name}</strong><small>${equipped ? 'Equipado' : reqText}</small></div>
          <small class="picker-item-desc">${item.desc}</small>
        `;
        if (unlocked && !equipped) {
          btn.onmouseenter = () => { this.previewItemId = item.id; this.renderAttrsOnly(); };
          btn.onmouseleave = () => { this.previewItemId = undefined; this.renderAttrsOnly(); };
          btn.onfocus = () => { this.previewItemId = item.id; this.renderAttrsOnly(); };
          btn.onblur = () => { this.previewItemId = undefined; this.renderAttrsOnly(); };
        }
        btn.onclick = () => {
          if (equipItem(records, this.selectedSlot, item.id, stats)) {
            this.previewItemId = undefined;
            this.activeLoadout = null;
            this.journal.applyMods();
            this.journal.save();
            this.render();
          }
        };
        list.append(btn);
      }
      picker.append(list);
    }

    this.renderAttrsOnly();
  }

  renderAttrsOnly() {
    const host = document.getElementById('bag-attrs');
    if (!host) return;
    const records = this.journal.records;
    const eq = records.equipment ?? {};
    const base = computeAttributes(records);
    const previewEq = this.previewItemId !== undefined
      ? { ...eq, [this.selectedSlot]: this.previewItemId }
      : eq;
    const next = computeAttributes(records, previewEq, records.setup);

    // Update 2D figure live during hover preview
    const figureHost = document.getElementById('doll-figure');
    if (figureHost && this.previewItemId !== undefined) {
      figureHost.innerHTML = renderPaperDollSvg(previewEq);
    }

    const resistanceBase = 100 / Math.max(0.2, base.lineLoad);
    const resistanceNext = 100 / Math.max(0.2, next.lineLoad);

    host.innerHTML = `
      <h4>Atributos</h4>
      <div class="attr-row"><span>Alcance de arremesso</span>${formatDiff(next.reach, base.reach, 'm', true, 1)}</div>
      <div class="attr-row"><span>Força da linha</span>${formatDiff(resistanceNext, resistanceBase, '%', true, 0)}</div>
      <div class="attr-row"><span>Reserva de linha</span>${formatDiff(next.lineReserve, base.lineReserve, 'm', true, 1)}</div>
      <div class="attr-row"><span>Tempo de ar</span>${formatDiff(next.airCapacity, base.airCapacity, 's', true, 0)}</div>
      <div class="attr-row"><span>Velocidade de nado</span>${formatDiff(next.finSpeed * 100, base.finSpeed * 100, '%', true, 0)}</div>
      <div class="attr-row"><span>Intensidade de luz</span>${formatDiff(next.lightStrength * 100, base.lightStrength * 100, '%', true, 0)}</div>
      <div class="attr-row"><span>Velocidade do barco</span>${formatDiff(next.boatSpeedScale * 100, base.boatSpeedScale * 100, '%', true, 0)}</div>
    `;
  }
}
