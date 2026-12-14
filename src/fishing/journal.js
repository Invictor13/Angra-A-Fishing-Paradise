import { Album } from '../ui/album.js';
import { Specimen } from '../ui/specimen.js';
import { progress, upgrades, improve, addCatch } from './progression.js';
const el=id=>document.getElementById(id);
function node(tag,text){
  const n=document.createElement(tag);
  n.textContent=text;
  return n;
}
import { baits,lines,reels,rig } from './tackle.js';
import { species } from './species.js';

const key = 'angra-fishing-journal-v1';
const weight = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export class FishingJournal {
  constructor(models) {
    this.records = {};
    try { this.records = JSON.parse(localStorage.getItem(key)) ?? {}; } catch { /* File storage can be disabled. */ }
    this.panel = document.getElementById('fishing-journal');
    this.page='inventory';
    this.viewer=new Specimen(el('model-view'),models);
    this.album=new Album(el('gallery'),message=>{
      const toast=el('photo-note');
      toast.textContent=message;
      toast.hidden=false;
      clearTimeout(this.timer);
      this.timer=setTimeout(()=>toast.hidden=true,2100);
    });
    for(const btn of this.panel.querySelectorAll('[data-page]')){
      btn.onclick=()=>{this.page=btn.dataset.page;this.render();};
    }
    for(const f of species)el('specimen').add(new Option(f.name,f.id));
    el('specimen').onchange=()=>this.specimen();
    this.status='Progresso local';
    this.close = document.getElementById('journal-close');
  }

  equip(session,dive,player){
    this.dive=dive;
    this.player=player;
    this.applyMods();
    this.session=session;
    this.controls=document.getElementById('tackle');
    this.hint=document.getElementById('tackle-hint');
    const setup=this.records.setup??{};
    const refresh=()=>{
      session.rig=rig(setup);
      const names=session.rig.bait.fav.map(id=>species.find(f=>f.id===id).name);
      this.hint.textContent='Atrai '+names.join(' e ')+' · '+session.rig.reel.reach.toLocaleString('pt-BR')+' m';
    };
    for(const [id,choices] of Object.entries({bait:baits,line:lines,reel:reels})){
      const select=document.getElementById(id);
      choices.forEach((choice,i)=>select.add(new Option(choice.name,i)));
      select.selectedIndex=choices[setup[id]]?Number(setup[id]):0;
      select.onchange=()=>{
        if(session.controlsRod)return;
        setup[id]=select.selectedIndex;
        this.records.setup=setup;
        refresh();
        this.save();
      };
    }
    refresh();
  }

  record(fish, location) {
    addCatch(this.records,fish,location);
    el('specimen').value=fish.id;
    this.save();
  }

  photograph(canvas,depth,place){
    this.album.capture(canvas,depth,place,()=>{
      this.records.photos=(this.records.photos??0)+1;
      this.save();
      if(this.panel.open)this.render();
    });
  }

  applyMods(){
    const [capacity,speed,strength]=upgrades.map(u=>u.values[this.records.mods?.[u.id]??0]);
    this.dive.capacity=capacity;
    this.dive.strength=strength/100;
    this.player.finSpeed=speed/100;
  }

  discover(site) {
    const discoveries = this.records.discoveries ??= [];
    if (discoveries.includes(site.name)) return false;
    discoveries.push(site.name);
    this.save();
    return true;
  }

  save() {
    try {
      localStorage.setItem(key, JSON.stringify(this.records));
      this.status='Salvo neste navegador';
    } catch { this.status='Sem espaço ou acesso · Progresso só nesta sessão'; }
    el('save-state').textContent=this.status;
  }

  specimen(){
    const f=species.find(f=>f.id===el('specimen').value);
    const record=this.records[f.id];
    const box=el('specimen-info');
    const bait=baits.find(b=>b.fav.includes(f.id));
    const tip=f.id==='Fantasma'?'Noite e crepúsculo chuvoso':f.id==='DouradoMar'?'Cardumes em dias claros':'';
    box.replaceChildren(node('h3',[f.rarity??'Comum',bait?.name,tip].filter(Boolean).join(' · ')));
    if(record){
      box.append(node('p',record.count+' capturas · Primeira em '+record.first),
        node('p','Maior peso · '+weight.format(record.best)+' kg · '+record.recordAt),
        node('p',record.longest?'Maior comprimento · '+record.longest+' cm · '+record.longestAt:'Comprimento disponível na próxima captura'));
    }else box.append(node('p','Ainda sem captura'));
    try{this.viewer.show(f.id);}
    catch{box.append(node('small','Visualização 3D indisponível neste navegador.'));}
  }

  render(){
    const stats=progress(this.records);
    el('rank').textContent='Nível '+stats.level;
    el('log-progress').value=stats.xp%30;
    el('xp').textContent=stats.xp+' XP · '+(30-stats.xp%30)+' para subir';
    el('save-state').textContent=this.status;
    for(const btn of this.panel.querySelectorAll('[data-page]'))btn.setAttribute('aria-pressed',String(btn.dataset.page===this.page));
    for(const sheet of this.panel.querySelectorAll('[data-sheet]'))sheet.hidden=sheet.id!==this.page;
    if(this.page==='species'){
      el('catalog').textContent=stats.known+' / '+species.length+' capturadas';
      this.specimen();
    }else if(this.page==='album')this.album.show();
    else if(this.page==='inventory'){
      this.controls.disabled=this.session.controlsRod;
      el('stock-title').textContent='Viveiro · '+stats.catches+' capturas no total';
      const stock=el('stock');
      stock.replaceChildren();
      for(const f of species){
        const r=this.records[f.id];
        if(!r?.kept)continue;
        const row=node('div','');
        row.className='log-row';
        const release=node('button','Soltar um');
        release.onclick=()=>{r.kept--;this.save();this.render();};
        row.append(node('strong',f.name+' × '+r.kept),release);
        stock.append(row);
      }
      if(!stock.children.length)stock.textContent='Vazio · Novas capturas entram aqui.';
    }else{
      el('points').textContent='Pontos disponíveis · '+stats.available;
      const mods=el('mods');
      mods.replaceChildren();
      for(const u of upgrades){
        const tier=this.records.mods?.[u.id]??0;
        const row=node('div','');
        row.className='log-row';
        const btn=node('button',tier===2?'Máximo':'Melhorar · 1 pt');
        btn.disabled=tier===2 || stats.available<1;
        btn.onclick=()=>{
          if(improve(this.records,u.id)){this.applyMods();this.save();this.render();}
        };
        const label=node('strong',u.name);
        label.append(node('small',u.values[tier]+(tier<2?' → '+u.values[tier+1]:'')+' '+u.unit));
        row.append(label,btn);
        mods.append(row);
      }
      el('journal-habitats').textContent=this.records.discoveries?.join(' · ')||'Mergulhe para registrar habitats.';
    }
  }

  show(){
    this.panel.showModal();
    this.render();
    this.close.focus();
  }
}
