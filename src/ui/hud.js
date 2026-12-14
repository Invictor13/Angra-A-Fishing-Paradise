const items = new Map([[1, { name: 'Vara de pesca', icon: './styles/vara-slot.png' }]]);

export function createHud() {
  const el = id => document.getElementById(id);
  const menu = el('menu');
  const title = el('menu-title');
  const play = el('play');
  const overfly = el('overfly');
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
  const slots = Array.from({ length: 9 }, (_, index) => {
    const slot = document.createElement('li');
    const key = index + 1;
    const item = items.get(key);
    slot.className = 'hotbar-slot';
    slot.setAttribute('aria-label', `Atalho ${key} · ${item?.name ?? 'Vazio'}`);
    slot.title = item?.name ?? 'Vazio';

    if (item) {
      const icon = document.createElement('img');
      icon.src = item.icon;
      icon.alt = '';
      slot.append(icon);
    }
    const number = document.createElement('kbd');
    number.textContent = key;
    slot.append(number);
    hotbar.append(slot);
    return slot;
  });

  let selectedSlot = 0;
  return {
    ready(start, startFlight) {
      play.disabled = false;
      play.textContent = 'Jogar';
      play.addEventListener('click', start);
      overfly.disabled = false;
      overfly.addEventListener('click', startFlight);
    },
    error(message) {
      el('load-error').textContent = message;
      el('load-error').hidden = false;
      play.hidden = true;
      overfly.hidden = true;
    },
    playing(on) {
      menu.hidden = on;
      hud.hidden = !on;
      if (!on) {
        title.textContent = 'Em pausa';
        play.textContent = 'Continuar';
        play.focus({ preventScroll: true });
      }
    },
    flying(on) {
      menu.hidden = on;
      flightControls.hidden = !on;
      if (!on) overfly.focus({ preventScroll: true });
    },
    select(slot) {
      if (slot === selectedSlot) return;
      slots[selectedSlot - 1]?.removeAttribute('aria-current');
      slots[slot - 1]?.setAttribute('aria-current', 'true');
      selectedSlot = slot;
    },
    update(interaction, message, pull, session) {
      const label = interaction?.label ?? '';
      prompt.hidden = !label;
      if (promptLabel.textContent !== label) promptLabel.textContent = label;

      const active = session.controlsRod;
      const text = label ? '' : message;
      feedback.classList.toggle('sr-only', active);
      fishingControls.hidden = !active;
      hotbar.hidden = active;
      if (active) {
        const fight = pull !== null;
        const freeLure = session.state === 'waiting';
        const bite = session.state === 'bite';
        fishingControls.dataset.state = bite ? 'bite' : session.state;
        el('fish-action').textContent = freeLure ? (session.reeling ? 'Recolhendo a isca' : 'Isca na água') : bite ? 'Fisgar' : fight ? session.fish.name :
          session.state === 'casting' ? 'Arremesso' : session.nearSchool ? 'Cardume' : session.rig.bait.name;
        el('fish-key').textContent = fight ? (session.direction > 0 ? 'Mouse ←' : 'Mouse →') : bite ? 'Clique esq.' : 'Segure clique esq.';
        el('fish-distance').textContent = session.distance.toFixed(1)+' m';
        el('fish-fight').hidden = !fight;
        if (fight) {
          fishingControls.style.setProperty('--pull', (pull*100)+'%');
          stamina.value = session.stamina;
          el('lift').textContent = pull>.79 ? 'Mouse ↓ · Solte' : pull<.27 ? 'Mouse ↑' : 'Segure clique esq.';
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
    },
  };
}

