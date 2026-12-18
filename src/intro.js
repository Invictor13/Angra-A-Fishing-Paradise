import { installVideoSettings } from './ui/video-settings.js';

const MIN_INTRO_MS = 3800;

function formatMb(bytes) {
  return (bytes / (1024 * 1024)).toFixed(1);
}

function runScript(url) {
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.onload=()=>{script.remove();resolve();};
    script.onerror=()=>{script.remove();reject(new Error('Falha ao carregar '+url));};
    script.src=url;
    document.head.appendChild(script);
  });
}

async function download(file,advance) {
  if(location.protocol==='file:') return file.url;
  const response=await fetch(file.url);
  if(!response.ok)throw new Error(file.name+' HTTP '+response.status);
  const chunks=[];
  const reader=response.body.getReader();
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    chunks.push(value);
    advance(value.byteLength);
  }
  return URL.createObjectURL(new Blob(chunks,{type:'application/javascript'}));
}

// Self-contained so the web build can decode the island off the UI thread.
async function inflate(data) {
  let bytes;
  if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(data);
  else {
    const decoded=atob(data);
    bytes=new Uint8Array(decoded.length);
    for(let i=0;i<decoded.length;i++)bytes[i]=decoded.charCodeAt(i);
  }
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function unpackIsland(url){
  const source=`
    self.__angraPacks={};
    importScripts(${JSON.stringify(url)});
    const [[id,data]]=self.__angraPacks.island;
    (${inflate.toString()})(data).then(bytes=>self.postMessage({id,bytes},[bytes.buffer]))
      .catch(()=>self.postMessage(null));
  `;
  const script=URL.createObjectURL(new Blob([source],{type:'application/javascript'}));
  let worker;
  try {
    worker=new Worker(script);
    return await new Promise(resolve=>{
      worker.onmessage=e=>resolve(e.data);
      worker.onerror=e=>{e.preventDefault();resolve(null);};
    });
  }catch{
    return null;
  }finally{
    worker?.terminate();
    URL.revokeObjectURL(script);
  }
}

async function downloadBinaryPack(file,advance) {
  const response=await fetch(file.binUrl);
  if(!response.ok)throw new Error(file.name+' HTTP '+response.status);
  const chunks=[];let received=0;
  const reader=response.body.getReader();
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    chunks.push(value);received+=value.byteLength;advance(value.byteLength);
  }
  const buffer=new Uint8Array(received);let at=0;
  for(const chunk of chunks){buffer.set(chunk,at);at+=chunk.byteLength;}
  const headerLength=new DataView(buffer.buffer).getUint32(0,true);
  const index=JSON.parse(new TextDecoder().decode(buffer.subarray(4,4+headerLength)));
  const payloadStart=4+headerLength;
  for(const entry of index){
    const gz=buffer.subarray(payloadStart+entry.offset,payloadStart+entry.offset+entry.length);
    const stream=new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'));
    globalThis.__angraAssets[entry.id]=new Uint8Array(await new Response(stream).arrayBuffer());
    // Yield between entries so decompression never monopolises the UI thread.
    await new Promise(resolve=>setTimeout(resolve,0));
  }
}

async function loadMainBundle(onProgress,onFallback) {
  const files=ANGRA_FILES.filter(file=>file.name!=='textures'||location.protocol==='file:');
  const webBinary=file=>location.protocol!=='file:'&&file.binUrl;
  const total=files.reduce((sum,file)=>sum+(webBinary(file)?file.binBytes:file.bytes),0);
  let loaded=0;
  const advance=bytes=>onProgress(loaded+=bytes,total);
  if(location.protocol==='file:')onFallback();
  globalThis.__angraAssets=Object.create(null);
  globalThis.__angraPacks=Object.create(null);
  const game=files.find(file=>file.name==='game');
  async function load(file){
    if(webBinary(file)){
      try { await downloadBinaryPack(file,advance); return; }
      catch(error){ console.warn('Pacote binário indisponível, usando .js:',file.name,error); }
    }
    const url=await download(file,advance);
    try {
      if(file.name==='island' && url.startsWith('blob:') && typeof Worker!=='undefined'){
        const result=await unpackIsland(url);
        if(result){
          globalThis.__angraAssets[result.id]=result.bytes;
          return;
        }
      }
      await runScript(url);
    }
    finally { if(url.startsWith('blob:'))URL.revokeObjectURL(url); }
    if(file===game)return;
    const entries=globalThis.__angraPacks[file.name];
    delete globalThis.__angraPacks[file.name];
    for(const [id,data] of entries){
      if(file.name==='textures'){
        globalThis.__angraAssets[id]=data;
        continue;
      }
      globalThis.__angraAssets[id]=await inflate(data);
    }
  }
  try {
    await Promise.all(files.filter(file=>file!==game&&file.name!=='textures').map(load));
    const localPhotos=files.find(file=>file.name==='textures');
    if(localPhotos)await load(localPhotos);
    await load(game);
  } finally {
    delete globalThis.__angraPacks;
    delete globalThis.__angraAssets;
  }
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

  const videoUi = installVideoSettings();
  const weakDevice = (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
    (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
  const activeQuality = videoUi?.activeProfile?.quality;
  if (weakDevice && activeQuality === 'maxima' && errEl) {
    errEl.textContent = 'Computador modesto detectado: se preferir mais FPS, clique na engrenagem no canto direito e escolha Mediana ou Leve.';
    errEl.hidden = false;
  }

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
