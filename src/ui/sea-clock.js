import { climates } from '../world/weather.js';

const climateIcons = {
  Auto: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 1-15.4 6.4M3 12A9 9 0 0 1 18.4 5.6"/><path d="M16 5.5h3v-3M8 18.5H5v3"/></svg>`,
  Limpo: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/></svg>`,
  Brisa: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="8.5" cy="8.5" r="3"/><path d="M8.5 3v1M8.5 13v1M3 8.5h1M13 8.5h1M11 16h7.5a2 2 0 1 0-1.9-2.6M4 19.5h11a1.8 1.8 0 1 1-1.7 2.4"/></svg>`,
  Ventania: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M3 9h12.5a2.5 2.5 0 1 0-2.3-3.4M3 13.5h15.5a2.3 2.3 0 1 1-2.1 3.2M5 17.5h7.5a2 2 0 1 1-1.8 2.8"/></svg>`,
  Nublado: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18h10a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7.1 8.8 3.8 3.8 0 0 0 7 18Z"/></svg>`,
  Neblina: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M6.5 12h11a3.2 3.2 0 0 0 .4-6.3A4.6 4.6 0 0 0 8.9 5a3.3 3.3 0 0 0-2.4 7ZM4 15.8h16M6 19.3h12"/></svg>`,
  Garoa: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 14.5h11a3.5 3.5 0 0 0 .6-6.9A5 5 0 0 0 8.4 6.5a3.5 3.5 0 0 0-1.9 8Z"/><path d="M9 17.8v1.5M13 18.8v1.5M16.5 17.5v1.5"/></svg>`,
  Chuva: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 14h11a3.5 3.5 0 0 0 .6-6.9A5 5 0 0 0 8.4 6a3.5 3.5 0 0 0-1.9 8Z"/><path d="m8.5 16.8-1 3.5M12.5 16.8l-1 3.5M16.5 16.8l-1 3.5"/></svg>`,
  Temporal: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 13.5h11a3.5 3.5 0 0 0 .6-6.9A5 5 0 0 0 8.4 5.5a3.5 3.5 0 0 0-1.9 8Z"/><path d="m13 13.8-2.2 4.2h3l-1.8 4"/></svg>`,
};

const seaOptions = [
  { value: -1, label: 'Auto' },
  { value: 0, label: 'Calmo' },
  { value: 0.35, label: 'Brando' },
  { value: 0.68, label: 'Ondulado' },
  { value: 1, label: 'Agitado' },
];

function dayPhase(hour) {
  if (hour < 5) return { key: 'night', label: 'Madrugada', sun: false };
  if (hour < 7.2) return { key: 'dawn', label: 'Amanhecer', sun: true };
  if (hour < 12) return { key: 'day', label: 'Manhã', sun: true };
  if (hour < 17) return { key: 'day', label: 'Tarde', sun: true };
  if (hour < 19.3) return { key: 'dusk', label: 'Entardecer', sun: true };
  return { key: 'night', label: 'Noite', sun: false };
}

export function installClock(journal, weather) {
  const el = id => document.getElementById(id);
  const modal = el('clock-modal');
  const closeBtn = el('clock-close');
  const dial = el('analog-clock');
  const ticks = el('clock-ticks');
  const celestial = el('clock-celestial');
  const handHour = el('clock-hand-hour');
  const handMin = el('clock-hand-min');
  const face = el('clock-face');
  const phaseEl = el('clock-phase');
  const skyEl = el('clock-sky');
  const slider = el('clock-minute');
  const fixed = el('clock-lock');
  const weatherGrid = el('weather-grid');
  const seaPills = el('sea-pills');
  const autoBtn = el('clock-auto');

  if (ticks && !ticks.children.length) {
    for (let i = 0; i < 60; i++) {
      const major = i % 5 === 0;
      const angle = (i * 6) * Math.PI / 180;
      const r1 = major ? 75 : 79;
      const r2 = 83;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', (100 + Math.sin(angle) * r1).toFixed(2));
      line.setAttribute('y1', (100 - Math.cos(angle) * r1).toFixed(2));
      line.setAttribute('x2', (100 + Math.sin(angle) * r2).toFixed(2));
      line.setAttribute('y2', (100 - Math.cos(angle) * r2).toFixed(2));
      line.setAttribute('class', major ? 'tick-major' : 'tick-minor');
      ticks.append(line);
    }
  }

  const climateButtons = ['Auto', ...Object.keys(climates)].map(name => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'weather-btn';
    btn.dataset.climate = name;
    btn.setAttribute('role', 'radio');
    btn.innerHTML = `${climateIcons[name] ?? climateIcons.Auto}<span>${name}</span>`;
    btn.onclick = () => {
      weather.climate = name;
      weather.update();
      sync();
      save();
    };
    weatherGrid?.append(btn);
    return btn;
  });

  const seaButtons = seaOptions.map(({ value, label }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sea-pill';
    btn.dataset.sea = String(value);
    btn.setAttribute('role', 'radio');
    btn.textContent = label;
    btn.onclick = () => {
      weather.sea = value;
      weather.update();
      sync();
      save();
    };
    seaPills?.append(btn);
    return btn;
  });

  const settings = journal.records.weather;
  if (settings) {
    if (Object.hasOwn(climates, settings.climate)) weather.climate = settings.climate;
    if ([0, 0.35, 0.68, 1].includes(settings.sea)) weather.sea = settings.sea;
    if (Number.isFinite(settings.hour)) weather.setHour(settings.hour, settings.fixed);
  }

  function sync() {
    const hour = ((weather.hour % 24) + 24) % 24;
    const minute = Math.round(hour * 60) % 1440;
    const h = Math.floor(minute / 60);
    const m = minute % 60;
    const phase = dayPhase(hour);

    if (slider) slider.value = minute;
    if (face) face.textContent = [h, m].map(v => String(v).padStart(2, '0')).join(':');
    if (phaseEl) phaseEl.textContent = phase.label;
    if (skyEl) skyEl.textContent = weather.climate === 'Auto' ? `Auto · ${weather.current}` : weather.current;
    if (fixed) fixed.checked = weather.fixed !== null;

    if (modal) modal.dataset.phase = phase.key;
    if (handHour && handMin) {
      const hAngle = ((hour % 12) * 30);
      const mAngle = m * 6;
      handHour.style.transform = `rotate(${hAngle}deg)`;
      handMin.style.transform = `rotate(${mAngle}deg)`;
    }
    if (celestial) {
      celestial.innerHTML = phase.sun
        ? `<circle r="6" fill="#ffd98a"/><circle r="10" fill="#ffd98a33"/>`
        : `<path d="M2 -5.5A5.5 5.5 0 1 0 6 3.5 4.4 4.4 0 0 1 2 -5.5Z" fill="#c7dcff"/>`;
    }
    for (const btn of climateButtons) {
      const active = btn.dataset.climate === weather.climate;
      btn.setAttribute('aria-checked', String(active));
    }
    for (const btn of seaButtons) {
      const active = Number(btn.dataset.sea) === weather.sea;
      btn.setAttribute('aria-checked', String(active));
    }
  }

  function applyHour(hour) {
    weather.setHour(((hour % 24) + 24) % 24, fixed?.checked ?? false);
    weather.update();
    sync();
  }

  function save() {
    journal.records.weather = {
      hour: weather.hour,
      fixed: fixed?.checked ?? false,
      climate: weather.climate,
      sea: weather.sea,
    };
    journal.save();
  }

  if (slider) {
    slider.oninput = () => applyHour(Number(slider.value) / 60);
    slider.onchange = save;
  }
  if (fixed) {
    fixed.onchange = () => {
      applyHour(weather.hour);
      save();
    };
  }
  for (const preset of modal?.querySelectorAll('.clock-presets [data-hour]') ?? []) {
    preset.onclick = () => {
      applyHour(Number(preset.dataset.hour));
      save();
    };
  }
  if (autoBtn) {
    autoBtn.onclick = () => {
      if (fixed) fixed.checked = false;
      weather.climate = 'Auto';
      weather.sea = -1;
      weather.setHour(weather.hour, false);
      weather.update();
      sync();
      save();
    };
  }

  if (dial) {
    let dragging = false;
    let lastHour12 = 0;
    let pm = false;
    const pointerHour = e => {
      const rect = dial.getBoundingClientRect();
      const dx = e.clientX - (rect.left + rect.width / 2);
      const dy = e.clientY - (rect.top + rect.height / 2);
      const angle = (Math.atan2(dx, -dy) + Math.PI * 2) % (Math.PI * 2);
      return (angle / (Math.PI * 2)) * 12;
    };
    dial.onpointerdown = e => {
      e.preventDefault();
      dial.setPointerCapture(e.pointerId);
      dragging = true;
      const cur = ((weather.hour % 24) + 24) % 24;
      pm = cur >= 12;
      lastHour12 = cur % 12;
      const next12 = pointerHour(e);
      if (lastHour12 > 9 && next12 < 3) pm = !pm;
      else if (lastHour12 < 3 && next12 > 9) pm = !pm;
      lastHour12 = next12;
      applyHour(next12 + (pm ? 12 : 0));
    };
    dial.onpointermove = e => {
      if (!dragging) return;
      const next12 = pointerHour(e);
      if (lastHour12 > 9 && next12 < 3) pm = !pm;
      else if (lastHour12 < 3 && next12 > 9) pm = !pm;
      lastHour12 = next12;
      applyHour(next12 + (pm ? 12 : 0));
    };
    const stopDrag = () => {
      if (!dragging) return;
      dragging = false;
      save();
    };
    dial.onpointerup = stopDrag;
    dial.onpointercancel = stopDrag;
    dial.onkeydown = e => {
      const step = { ArrowLeft: -0.25, ArrowRight: 0.25, ArrowDown: -1, ArrowUp: 1 }[e.key];
      if (!step) return;
      e.preventDefault();
      applyHour(weather.hour + step);
      save();
    };
  }

  sync();
  return {
    modal,
    sync,
    open() {
      modal?.showModal();
      sync();
      closeBtn?.focus();
    },
    get preview() {
      return Boolean(modal?.open);
    },
  };
}
