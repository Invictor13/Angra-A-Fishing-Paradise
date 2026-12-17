const compassIcon = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <circle cx="12" cy="12" r="8.5"/>
  <polygon points="14.8,9.2 13.1,13.1 9.2,14.8 10.9,10.9" fill="currentColor" stroke="none"/>
  <path d="M12 2.2v1.6M12 20.2v1.6M2.2 12h1.6M20.2 12h1.6"/>
</svg>`;

const cameraIcon = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M4 8.5A2 2 0 0 1 6 6.5h2.2l1.3-1.8h5l1.3 1.8H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>
  <circle cx="12" cy="12.8" r="3.4"/>
  <circle cx="17" cy="9.3" r=".7" fill="currentColor" stroke="none"/>
</svg>`;

const clockIcon = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <circle cx="12" cy="12" r="8.5"/>
  <line id="hotbar-clock-hour" x1="12" y1="12" x2="12" y2="7.8"/>
  <line id="hotbar-clock-min" x1="12" y1="12" x2="12" y2="5.6"/>
  <circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none"/>
</svg>`;

const items = new Map([
  [1, { name: 'Vara de pesca', icon: './styles/vara-slot.png' }],
  [2, { name: 'Bússola', svg: compassIcon }],
  [3, { name: 'Máquina fotográfica', svg: cameraIcon }],
  [4, { name: 'Relógio e clima', svg: clockIcon }],
]);

export function createHud() {
  const el = id => document.getElementById(id);
  const menu = el('menu');
  const title = el('menu-title');
  const play = el('play');
  const tourOpen = el('tour-open');
  const flightControls = el('flight-controls');
  const hud = el('hud');
  const prompt = el('interaction');
  const promptLabel = el('interaction-label');
  const feedback = el('feedback');
  const feedbackText = el('feedback-text');
  const tension = el('tension');
  const stamina = el('fish-stamina');
  const fishingControls = el('fishing-controls');
  const hotbar = el('hotbar');
  const diveHint = el('dive-hint');
  const compassHud = el('compass-hud');
  const compassNeedle = el('compass-needle');
  const compassNorth = el('compass-north');
  const compassTitle = el('compass-title');
  const compassDist = el('compass-dist');
  const cameraOverlay = el('camera-overlay');
  const cameraCount = el('camera-count');
  const cameraFlash = el('camera-flash');
  const mapBtn = el('hud-map-btn');
  const bagBtn = el('hud-bag-btn');
  const bagCount = el('bag-count');
  const journalBtn = el('hud-journal-btn');
  const journalSub = journalBtn?.querySelector('small');
  const pauseBtn = el('hud-pause-btn');

  const slots = Array.from({ length: 9 }, (_, index) => {
    const slot = document.createElement('li');
    const key = index + 1;
    const item = items.get(key);
    slot.className = 'hotbar-slot';
    slot.setAttribute('aria-label', `Atalho ${key} · ${item?.name ?? 'Vazio'}`);
    slot.title = item?.name ?? 'Vazio';

    if (item?.icon) {
      const icon = document.createElement('img');
      icon.src = item.icon;
      icon.alt = '';
      slot.append(icon);
    } else if (item?.svg) {
      const wrap = document.createElement('span');
      wrap.className = 'hotbar-svg';
      wrap.innerHTML = item.svg;
      slot.append(wrap);
    }
    if (key === 2) {
      const dot = document.createElement('i');
      dot.className = 'slot-dot';
      dot.hidden = true;
      slot.append(dot);
    }
    const number = document.createElement('kbd');
    number.textContent = key;
    slot.append(number);
    hotbar.append(slot);
    return slot;
  });
  const compassDot = slots[1].querySelector('.slot-dot');
  const hotbarClockHour = el('hotbar-clock-hour');
  const hotbarClockMin = el('hotbar-clock-min');

  let selectedSlot = 0;
  let flashTimer = null;
  let touchUi = false;
  return {
    get selectedSlot() {
      return selectedSlot;
    },
    setTouch(on) {
      touchUi = Boolean(on);
      if (typeof document !== 'undefined') {
        document.body.classList.toggle('touch-ui', touchUi);
      }
      if (journalSub) {
        journalSub.textContent = touchUi ? 'Angra dos Reis · Caderno' : 'Angra dos Reis · J · Caderno';
      }
    },
    onActions({ onMap, onBackpack, onSlot, onJournal, onPause }) {
      mapBtn?.addEventListener('click', e => { e.stopPropagation(); onMap?.(); });
      bagBtn?.addEventListener('click', e => { e.stopPropagation(); onBackpack?.(); });
      journalBtn?.addEventListener('click', e => { e.stopPropagation(); onJournal?.(); });
      pauseBtn?.addEventListener('click', e => { e.stopPropagation(); onPause?.(); });
      slots.forEach((slot, index) => {
        slot.addEventListener('click', e => { e.stopPropagation(); onSlot?.(index + 1); });
      });
    },
    ready(start) {
      play.disabled = false;
      play.textContent = 'Modo História';
      play.addEventListener('click', start);
      if (tourOpen) tourOpen.disabled = false;
    },
    error(message) {
      el('load-error').textContent = message;
      el('load-error').hidden = false;
      play.hidden = true;
      if (tourOpen) tourOpen.hidden = true;
    },
    playing(on) {
      menu.hidden = on;
      hud.hidden = !on;
      if (!on) {
        title.innerHTML = '<span class="brand-prefix">Angra-A</span> <em>Fishing Paradise</em> · Pausa';
        play.textContent = 'Continuar';
        play.focus({ preventScroll: true });
      }
    },
    flying(on) {
      menu.hidden = on;
      flightControls.hidden = !on;
    },
    select(slot) {
      if (slot === selectedSlot) return;
      slots[selectedSlot - 1]?.removeAttribute('aria-current');
      slots[slot - 1]?.setAttribute('aria-current', 'true');
      selectedSlot = slot;
    },
    flashCamera() {
      if (!cameraFlash) return;
      cameraFlash.hidden = false;
      cameraFlash.classList.remove('active');
      void cameraFlash.offsetWidth;
      cameraFlash.classList.add('active');
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => { cameraFlash.hidden = true; }, 220);
    },
    update(interaction, message, pull, session, extra = {}) {
      const label = interaction?.label ?? '';
      prompt.hidden = !label;
      if (promptLabel.textContent !== label) promptLabel.textContent = label;

      const active = session.controlsRod;
      const text = label ? '' : message;
      feedback.parentElement.classList.toggle('village-speech',Boolean(extra.speaking && !label));
      feedback.classList.toggle('sr-only', active);
      fishingControls.hidden = !active;
      hotbar.hidden = active;
      if (mapBtn) mapBtn.hidden = active;
      if (bagBtn) bagBtn.hidden = active;

      if (active) {
        const fight = pull !== null;
        const freeLure = session.state === 'waiting';
        const bite = session.state === 'bite';
        fishingControls.dataset.state = bite ? 'bite' : session.state;
        el('fish-action').textContent = freeLure ? (session.reeling ? 'Recolhendo a isca' : 'Isca na água') : bite ? 'Fisgar' : fight ? session.fish.name :
          session.state === 'casting' ? 'Arremesso' : session.nearSchool ? 'Cardume' : session.rig.bait.name;
        el('fish-key').textContent = fight
          ? (session.direction > 0 ? (touchUi ? 'Arraste ←' : 'Mouse ←') : (touchUi ? 'Arraste →' : 'Mouse →'))
          : bite ? (touchUi ? 'Fisgar!' : 'Clique esq.') : (touchUi ? 'Segure Recolher' : 'Segure clique esq.');
        el('fish-distance').textContent = session.distance.toFixed(1)+' m';
        el('fish-fight').hidden = !fight;
        if (fight) {
          fishingControls.style.setProperty('--pull', (pull*100)+'%');
          stamina.value = session.stamina;
          el('lift').textContent = pull>.79
            ? (touchUi ? 'Arraste ↓ · Solte' : 'Mouse ↓ · Solte')
            : pull<.27 ? (touchUi ? 'Arraste ↑' : 'Mouse ↑')
              : (touchUi ? 'Segure Recolher' : 'Segure clique esq.');
        }
      }
      feedback.hidden = !text && pull === null;
      if (feedbackText.textContent !== text) feedbackText.textContent = text;
      tension.hidden = pull === null;

      stamina.hidden = pull === null;
      if (pull !== null) {
        tension.value = pull;
        stamina.value = session.stamina;
        tension.dataset.high = String(pull >= 0.74);
      }

      const { dive, player, boat, chart, camera, albumCount = 0, bagCount: kept = 0, hour } = extra;
      if (Number.isFinite(hour) && hotbarClockHour && hotbarClockMin) {
        const totalMinutes = Math.round(hour * 60) % 1440;
        const hAngle = ((totalMinutes / 60) % 12) * 30;
        const mAngle = (totalMinutes % 60) * 6;
        hotbarClockHour.style.transform = `rotate(${hAngle}deg)`;
        hotbarClockMin.style.transform = `rotate(${mAngle}deg)`;
      }
      if (bagCount) {
        bagCount.hidden = kept <= 0;
        if (kept > 0 && bagCount.textContent !== String(kept)) bagCount.textContent = String(kept);
      }

      const showDiveHint = Boolean(!touchUi && !active && player?.swimming && !boat?.aboard && !dive?.submerged);
      if (diveHint) diveHint.hidden = !showDiveHint;

      const hasTarget = Boolean(chart?.target);
      if (compassDot) compassDot.hidden = !hasTarget;

      const showCompass = !active && selectedSlot === 2;
      if (compassHud) {
        compassHud.hidden = !showCompass;
        if (showCompass) {
          const guide = chart?.guidance(camera);
          const heading = guide ? guide.yaw : (chart?.heading(camera) ?? 0);
          compassNorth.style.transform = `rotate(${-heading}rad) translateY(-16px) rotate(${heading}rad)`;
          if (guide) {
            compassHud.dataset.guided = guide.arrived ? 'arrived' : 'active';
            compassNeedle.style.transform = guide.arrived ? 'rotate(0rad) scale(0.85)' : `rotate(${guide.turn}rad)`;
            compassTitle.textContent = guide.target.name;
            compassDist.textContent = guide.arrived ? 'Você chegou ao local' : `${Math.round(guide.distance)} m`;
          } else {
            compassHud.dataset.guided = 'idle';
            compassNeedle.style.transform = `rotate(${-heading}rad)`;
            compassTitle.textContent = 'Bússola';
            compassDist.textContent = touchUi ? 'Marque um destino no Mapa' : 'Marque um destino no Mapa (M)';
          }
        }
      }

      const showCamera = !active && selectedSlot === 3;
      if (cameraOverlay) {
        cameraOverlay.hidden = !showCamera;
        if (showCamera && cameraCount) {
          const countText = `${albumCount} / 12`;
          if (cameraCount.textContent !== countText) cameraCount.textContent = countText;
        }
      }
    },
  };
}

