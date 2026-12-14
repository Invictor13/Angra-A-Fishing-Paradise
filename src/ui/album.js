const prefix='angra-dive-photo-';
const limit=12;

export class Album {
  constructor(host,notify){
    this.host=host;
    this.notify=notify;
    this.photos=[];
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
    const grid=this.host;
    grid.replaceChildren();
    document.getElementById('photo-count').textContent=this.photos.length+' / '+limit;
    for(const photo of this.photos){
      const box=document.createElement('article');
      const img=new Image();
      img.src=photo.url;img.alt=photo.place;
      const label=document.createElement('strong');
      label.textContent=photo.place+' · '+photo.depth+' m';
      const meta=document.createElement('small');
      meta.textContent=new Date(photo.date).toLocaleString('pt-BR')+(photo.temporary?' · Temporária':'');
      const link=document.createElement('a');
      link.href=photo.url;link.download='Bonfim-'+photo.date+'.jpg';link.textContent='Baixar JPG';
      const del=document.createElement('button');
      del.textContent='Excluir';
      del.onclick=()=>{
        if(!confirm('Excluir esta foto do álbum?'))return;
        try{if(!photo.temporary)localStorage.removeItem(photo.key);}
        catch{meta.textContent='Não foi possível excluir';return;}
        this.photos.splice(this.photos.indexOf(photo),1);
        this.show();
      };
      box.append(img,label,meta,link,del);
      grid.append(box);
    }
  }
}
