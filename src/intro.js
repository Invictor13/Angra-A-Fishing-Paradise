const ESTIMATED_BUNDLE_BYTES = 92906391;
const MIN_INTRO_MS = 3800;

function formatMb(bytes) {
  return (bytes / (1024 * 1024)).toFixed(1);
}

function injectBlobScript(blob) {
  const url = URL.createObjectURL(blob);
  const s = document.createElement('script');
  s.src = url;
  s.onload = () => URL.revokeObjectURL(url);
  s.onerror = () => {
    URL.revokeObjectURL(url);
    window.dispatchEvent(new CustomEvent('afp:error', {
      detail: 'Não foi possível executar o pacote principal do jogo.',
    }));
  };
  document.head.appendChild(s);
}

async function loadMainBundle(onProgress, onFallback) {
  if (location.protocol === 'file:') {
    onFallback();
    const s = document.createElement('script');
    s.src = './play/game.js';
    document.head.appendChild(s);
    return;
  }

  const res = await fetch('./play/game.js');
  if (!res.ok) throw new Error(`Falha ao baixar play/game.js (${res.status})`);
  const totalHeader = Number(res.headers.get('content-length')) || 0;
  const compressed = !!res.headers.get('content-encoding');
  const total = (!compressed && totalHeader > 0) ? totalHeader : ESTIMATED_BUNDLE_BYTES;

  if (!res.body?.getReader) {
    const blob = await res.blob();
    onProgress(blob.size, blob.size);
    injectBlobScript(blob);
    return;
  }

  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    onProgress(loaded, Math.max(total, loaded));
  }
  injectBlobScript(new Blob(chunks, { type: 'application/javascript' }));
}

function bootIntro() {
  const overlay = document.getElementById('intro-overlay');
  const signature = document.getElementById('intro-signature');
  const stageEl = document.getElementById('intro-stage');
  const pctEl = document.getElementById('intro-percent');
  const fillEl = document.getElementById('intro-bar-fill');
  const skipBtn = document.getElementById('intro-skip');
  const errEl = document.getElementById('intro-error');
  if (!overlay) return;

  requestAnimationFrame(() => signature?.classList.add('is-visible'));

  let progress = 2;
  let gameReady = false;
  let dismissed = false;
  const startedAt = performance.now();

  const updateProgress = (pct, label) => {
    progress = Math.max(progress, Math.min(100, pct));
    overlay.style.setProperty('--boot', (progress / 100).toFixed(3));
    if (fillEl) fillEl.style.width = `${progress.toFixed(1)}%`;
    if (pctEl) pctEl.textContent = `${Math.round(progress)}%`;
    if (label && stageEl) stageEl.textContent = label;
  };

  const finishIntro = () => {
    if (dismissed) return;
    dismissed = true;
    overlay.classList.add('is-leaving');
    window.removeEventListener('keydown', onKey);
    setTimeout(() => overlay.remove(), 780);
  };

  const onKey = (e) => {
    if (gameReady && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) {
      e.preventDefault();
      finishIntro();
    }
  };
  window.addEventListener('keydown', onKey);
  skipBtn?.addEventListener('click', finishIntro);

  window.addEventListener('afp:progress', (e) => {
    const detail = e.detail || {};
    if (typeof detail.percent === 'number') updateProgress(detail.percent, detail.stage);
  });

  window.addEventListener('afp:ready', () => {
    gameReady = true;
    updateProgress(100, 'Pronto para navegar em Angra');
    if (skipBtn) skipBtn.hidden = false;
    const waitMs = Math.max(0, MIN_INTRO_MS - (performance.now() - startedAt));
    setTimeout(finishIntro, waitMs);
  });

  window.addEventListener('afp:error', (e) => {
    if (errEl) {
      errEl.textContent = e.detail || 'Erro ao carregar o jogo.';
      errEl.hidden = false;
    }
  });

  loadMainBundle(
    (loaded, total) => {
      const pct = 4 + (loaded / total) * 60;
      updateProgress(pct, `Baixando ilha e recifes (${formatMb(loaded)} / ${formatMb(total)} MB)…`);
    },
    () => {
      updateProgress(35, 'Carregando arquivos locais da ilha…');
    },
  ).catch((err) => {
    console.error(err);
    window.dispatchEvent(new CustomEvent('afp:error', {
      detail: 'Falha ao baixar os arquivos do jogo. Verifique sua conexão e recarregue a página.',
    }));
  });
}

bootIntro();
