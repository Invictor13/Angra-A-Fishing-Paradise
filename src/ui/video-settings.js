import { VIDEO_MODES, readSavedVideoMode, renderProfile, saveVideoMode } from '../core/video-profile.js';

export function installVideoSettings() {
  const openBtn = document.getElementById('video-settings-btn');
  const badgeEl = document.getElementById('video-current-label');
  const modal = document.getElementById('video-modal');
  const closeBtn = document.getElementById('video-close');
  const grid = document.getElementById('video-presets');
  const noteEl = document.getElementById('video-note');
  const applyBtn = document.getElementById('video-apply');
  const tabVideo = document.getElementById('settings-tab-video');
  const tabSaves = document.getElementById('settings-tab-saves');
  const paneVideo = document.getElementById('settings-pane-video');
  const paneSaves = document.getElementById('settings-pane-saves');
  const saveSummaryEl = document.getElementById('save-summary');
  const saveRawWrap = document.getElementById('save-raw-wrap');
  const saveRawEl = document.getElementById('save-raw');
  const saveNoteEl = document.getElementById('save-note');
  const saveDeleteBtn = document.getElementById('save-delete-btn');
  const saveConfirmBtn = document.getElementById('save-confirm-btn');
  const saveCancelBtn = document.getElementById('save-cancel-btn');
  if (!openBtn || !modal || !grid) return null;

  const SAVE_KEY = 'angra-fishing-journal-v1';
  const PHOTO_PREFIX = 'angra-dive-photo-';

  function setTab(tab) {
    const isVideo = tab === 'video';
    if (tabVideo) tabVideo.setAttribute('aria-selected', String(isVideo));
    if (tabSaves) tabSaves.setAttribute('aria-selected', String(!isVideo));
    if (paneVideo) paneVideo.hidden = !isVideo;
    if (paneSaves) paneSaves.hidden = isVideo;
    if (!isVideo) {
      resetDeleteConfirm();
      renderSaveSummary();
    }
  }

  function collectSaveInfo() {
    let rawJournal = null;
    let parsed = null;
    const photoKeys = [];
    let totalBytes = 0;
    try {
      rawJournal = localStorage.getItem(SAVE_KEY);
      if (rawJournal) {
        totalBytes += rawJournal.length * 2;
        parsed = JSON.parse(rawJournal);
      }
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(PHOTO_PREFIX)) {
          photoKeys.push(k);
          totalBytes += (localStorage.getItem(k)?.length ?? 0) * 2;
        }
      }
    } catch {
      return { error: 'Armazenamento local bloqueado neste navegador.', hasSave: false, photoKeys: [] };
    }
    const hasSave = Boolean(rawJournal || photoKeys.length);
    return { hasSave, rawJournal, parsed, photoKeys, totalBytes };
  }

  function addStat(parent, label, value) {
    const box = document.createElement('div');
    box.className = 'save-stat';
    const small = document.createElement('small');
    small.textContent = label;
    const strong = document.createElement('strong');
    strong.textContent = value;
    box.append(small, strong);
    parent.append(box);
  }

  function resetDeleteConfirm() {
    if (saveDeleteBtn) saveDeleteBtn.hidden = false;
    if (saveConfirmBtn) saveConfirmBtn.hidden = true;
    if (saveCancelBtn) saveCancelBtn.hidden = true;
  }

  function renderSaveSummary() {
    if (!saveSummaryEl) return;
    saveSummaryEl.replaceChildren();
    const info = collectSaveInfo();
    if (info.error) {
      const msg = document.createElement('div');
      msg.className = 'save-empty';
      msg.textContent = info.error;
      saveSummaryEl.append(msg);
      if (saveRawWrap) saveRawWrap.hidden = true;
      if (saveDeleteBtn) saveDeleteBtn.disabled = true;
      return;
    }
    if (!info.hasSave) {
      const empty = document.createElement('div');
      empty.className = 'save-empty';
      empty.textContent = 'Nenhum save local encontrado. Um novo progresso será criado ao jogar.';
      saveSummaryEl.append(empty);
      if (saveRawWrap) saveRawWrap.hidden = true;
      if (saveDeleteBtn) saveDeleteBtn.disabled = true;
      return;
    }

    const r = info.parsed ?? {};
    const speciesMap = r.species && typeof r.species === 'object' ? r.species : {};
    const discoveredCount = Array.isArray(r.discovered)
      ? r.discovered.length
      : Object.keys(speciesMap).length;
    const caughtCount = Number.isFinite(r.caught)
      ? r.caught
      : Object.values(speciesMap).reduce((s, e) => s + (Number(e?.count) || 0), 0);
    const keptCount = Array.isArray(r.kept) ? r.kept.length : 0;
    const points = Number.isFinite(r.points) ? r.points : 0;
    const skillLevels = r.skills && typeof r.skills === 'object'
      ? Object.values(r.skills).reduce((s, v) => s + (Number(v) || 0), 0)
      : 0;
    const kb = Math.max(1, Math.round(info.totalBytes / 1024));

    addStat(saveSummaryEl, 'Espécies descobertas', String(discoveredCount));
    addStat(saveSummaryEl, 'Peixes capturados', String(caughtCount));
    addStat(saveSummaryEl, 'Peixes no viveiro', String(keptCount));
    addStat(saveSummaryEl, 'Pontos / Skills', `${points} pts · ${skillLevels} níveis`);
    addStat(saveSummaryEl, 'Fotos no álbum', String(info.photoKeys.length));
    addStat(saveSummaryEl, 'Espaço ocupado', `${kb} KB`);

    if (saveRawWrap && saveRawEl) {
      saveRawEl.textContent = info.parsed ? JSON.stringify(info.parsed, null, 2) : '(apenas fotos no álbum)';
      saveRawWrap.hidden = false;
      saveRawWrap.open = false;
    }
    if (saveDeleteBtn) saveDeleteBtn.disabled = false;
  }

  tabVideo?.addEventListener('click', () => setTab('video'));
  tabSaves?.addEventListener('click', () => setTab('saves'));

  saveDeleteBtn?.addEventListener('click', () => {
    if (saveDeleteBtn.disabled) return;
    saveDeleteBtn.hidden = true;
    if (saveConfirmBtn) saveConfirmBtn.hidden = false;
    if (saveCancelBtn) saveCancelBtn.hidden = false;
    if (saveNoteEl) saveNoteEl.textContent = 'Tem certeza? Isso apagará seu progresso e fotos salvos neste navegador.';
  });

  saveCancelBtn?.addEventListener('click', () => {
    resetDeleteConfirm();
    if (saveNoteEl) saveNoteEl.textContent = '';
  });

  saveConfirmBtn?.addEventListener('click', () => {
    const info = collectSaveInfo();
    try {
      localStorage.removeItem(SAVE_KEY);
      for (const k of info.photoKeys) localStorage.removeItem(k);
      window.dispatchEvent(new CustomEvent('angra-save-deleted'));
      resetDeleteConfirm();
      renderSaveSummary();
      if (saveNoteEl) saveNoteEl.textContent = 'Save excluído com sucesso.';
    } catch {
      if (saveNoteEl) saveNoteEl.textContent = 'Não foi possível excluir o save neste navegador.';
    }
  });

  const activeProfile = renderProfile(location.search, navigator, readSavedVideoMode());
  const activeQuality = activeProfile.quality;
  let pendingQuality = activeQuality;

  if (badgeEl) {
    badgeEl.textContent = VIDEO_MODES[activeQuality]?.label ?? 'Máxima';
  }

  const cards = Object.values(VIDEO_MODES).map(spec => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'video-option';
    btn.dataset.quality = spec.id;
    btn.setAttribute('role', 'radio');
    btn.innerHTML = `
      <span class="video-option-head">
        <strong>${spec.title}</strong>
        ${spec.id === activeQuality ? '<em class="video-badge">Em uso</em>' : ''}
      </span>
      <small>${spec.summary}</small>
    `;
    btn.addEventListener('click', () => {
      pendingQuality = spec.id;
      sync();
    });
    grid.append(btn);
    return btn;
  });

  function sync() {
    for (const card of cards) {
      const selected = card.dataset.quality === pendingQuality;
      card.setAttribute('aria-checked', String(selected));
    }
    const unchanged = pendingQuality === activeQuality;
    const spec = VIDEO_MODES[pendingQuality];
    if (noteEl) {
      noteEl.textContent = unchanged
        ? `Atualmente jogando em ${spec.title}. Selecione outro perfil acima se quiser alterar.`
        : `Mudará de ${VIDEO_MODES[activeQuality].title} para ${spec.title}. A cena será recarregada para ajustar texturas, sombras e oceano.`;
    }
    if (applyBtn) {
      applyBtn.disabled = unchanged;
      applyBtn.textContent = unchanged ? 'Configuração atual' : `Aplicar (${spec.label}) e reiniciar`;
    }
  }

  openBtn.addEventListener('click', () => {
    pendingQuality = activeQuality;
    sync();
    setTab('video');
    if (saveNoteEl) saveNoteEl.textContent = '';
    modal.showModal();
  });

  closeBtn?.addEventListener('click', () => modal.close());
  modal.addEventListener('click', e => {
    if (e.target === modal) modal.close();
  });
  modal.addEventListener('close', () => {
    openBtn.focus({ preventScroll: true });
  });

  applyBtn?.addEventListener('click', () => {
    if (pendingQuality === activeQuality) return;
    saveVideoMode(pendingQuality);
    const url = new URL(location.href);
    url.searchParams.set('modo', pendingQuality);
    location.href = url.toString();
  });

  sync();
  return { activeProfile };
}
