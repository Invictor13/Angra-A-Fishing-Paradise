const prefix='angra-dive-photo-';
const limit=12;
const perPage=4;
const perSpread=perPage*2;

export class Album {
  constructor(host,notify){
    this.host=host;
    this.notify=notify;
    this.photos=[];
    this.page=0;
    try{
      for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i);
        if(key?.startsWith(prefix)){
          const entry=JSON.parse(localStorage.getItem(key));
          if(entry.url?.startsWith('data:image/jpeg;'))this.photos.push({...entry,key});
        }
      }
      this.photos.sort((a,b)=>b.date-a.date);
    }catch{this.notify('Álbum local indisponível');}
    document.getElementById('album-prev')?.addEventListener?.('click',()=>{if(this.page>0){this.page--;this.show();}});
    document.getElementById('album-next')?.addEventListener?.('click',()=>{
      if((this.page+1)*perSpread<this.photos.length){this.page++;this.show();}
    });
  }

  // Copy only on shutter, immediately after WebGL draws and before presenting.
  capture(canvas,depth,place,onShot){
    if(this.busy)return;
    if(this.photos.length>=limit){this.notify('Álbum cheio · J para organizar');return;}
    const frame=document.createElement('canvas');
    const ratio=Math.min(1,1280/canvas.width,960/canvas.height);
    frame.width=Math.max(1,Math.round(canvas.width*ratio));
    frame.height=Math.max(1,Math.round(canvas.height*ratio));
    const date=Date.now(),key=prefix+date;
    this.busy=true;
    try{
      frame.getContext('2d').drawImage(canvas,0,0,frame.width,frame.height);
      frame.toBlob(blob=>{
        if(!blob){this.busy=false;this.notify('Foto indisponível');return;}
        const reader=new FileReader();
        reader.onerror=()=>{this.busy=false;this.notify('Falha ao ler a foto');};
        reader.onload=()=>{
          const entry={date,place,depth:depth.toFixed(1),url:reader.result,key};
          try{
            // Keep room in the browser quota for the journal and future records.
            const used=this.photos.reduce((n,p)=>n+(p.temporary?0:p.url.length),0);
            if(used+entry.url.length>3200000)throw new Error('Album capacity');
            localStorage.setItem(key,JSON.stringify(entry));
            this.notify('Foto salva · J');
          }catch{
            entry.temporary=true;
            this.notify('Foto temporária · Baixe pelo álbum');
          }
          this.photos.unshift(entry);
          this.busy=false;
          onShot();
        };
        reader.readAsDataURL(blob);
      },'image/jpeg',.86);
    }catch{this.busy=false;this.notify('Não foi possível fotografar');}
  }

  show(){
    const spread=this.host;
    spread.replaceChildren();
    const totalPages=Math.max(1,Math.ceil(this.photos.length/perSpread));
    if(this.page>=totalPages)this.page=totalPages-1;
    document.getElementById('photo-count').textContent=this.photos.length+' / '+limit;
    const prev=document.getElementById('album-prev');
    const next=document.getElementById('album-next');
    const label=document.getElementById('album-page-label');
    if(prev)prev.disabled=this.page<=0;
    if(next)next.disabled=this.page>=totalPages-1;
    if(label)label.textContent=`Folha ${this.page+1} de ${totalPages}`;
    for(let pageIdx=0;pageIdx<2;pageIdx++){
      const pageEl=document.createElement('article');
      pageEl.className='album-page';
      const grid=document.createElement('div');
      grid.className='album-page-grid';
      for(let slot=0;slot<perPage;slot++){
        const photo=this.photos[this.page*perSpread+pageIdx*perPage+slot];
        const slotEl=document.createElement('div');
        slotEl.className='album-slot';
        if(photo){
          const frame=document.createElement('button');
          frame.type='button';
          frame.className='album-photo-mount';
          frame.setAttribute('aria-label','Ampliar foto: '+photo.place);
          const img=new Image();
          img.src=photo.url;img.alt=photo.place;
          frame.append(img);
          frame.onclick=()=>this.openLightbox(photo);
          const cap=document.createElement('strong');
          cap.className='album-caption';
          cap.textContent=photo.place+' · '+photo.depth+' m';
          const meta=document.createElement('small');
          meta.className='album-date';
          meta.textContent=new Date(photo.date).toLocaleString('pt-BR')+(photo.temporary?' · Temporária':'');
          slotEl.append(frame,cap,meta);
        }else{
          slotEl.classList.add('album-slot-empty');
          const empty=document.createElement('small');
          empty.textContent=this.photos.length===0&&pageIdx===0&&slot===0
            ?'Selecione a Câmera [3] e aperte P para registrar sua primeira foto.'
            :'Espaço livre';
          slotEl.append(empty);
        }
        grid.append(slotEl);
      }
      pageEl.append(grid);
      spread.append(pageEl);
    }
  }

  openLightbox(photo){
    const box=document.getElementById('photo-lightbox');
    if(!box)return;
    const img=document.getElementById('lightbox-img');
    const cap=document.getElementById('lightbox-caption');
    const dl=document.getElementById('lightbox-download');
    const copy=document.getElementById('lightbox-copy');
    const del=document.getElementById('lightbox-delete');
    const close=document.getElementById('lightbox-close');
    img.src=photo.url;
    img.alt=photo.place;
    cap.textContent=photo.place+' · '+photo.depth+' m · '+new Date(photo.date).toLocaleString('pt-BR');
    dl.href=photo.url;
    dl.download='Angra-'+photo.date+'.jpg';
    copy.onclick=async()=>{
      try{
        const c=document.createElement('canvas');
        c.width=img.naturalWidth||1280;c.height=img.naturalHeight||720;
        c.getContext('2d').drawImage(img,0,0,c.width,c.height);
        const blob=await new Promise(res=>c.toBlob(res,'image/png'));
        await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
        this.notify('Foto copiada');
      }catch{
        this.notify('Use Baixar JPG neste navegador');
      }
    };
    del.onclick=()=>{
      if(!confirm('Excluir esta foto do álbum?'))return;
      try{if(!photo.temporary)localStorage.removeItem(photo.key);}
      catch{this.notify('Não foi possível excluir');return;}
      this.photos.splice(this.photos.indexOf(photo),1);
      box.hidden=true;
      this.show();
    };
    close.onclick=()=>{box.hidden=true;};
    box.onclick=e=>{if(e.target===box)box.hidden=true;};
    box.hidden=false;
  }
}
