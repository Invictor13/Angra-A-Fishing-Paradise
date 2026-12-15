export class ReefReview {
  constructor(baseCamera, strength, prepare, changeMode) {
    this.camera = baseCamera.clone(false);
    this.baseCamera = baseCamera;
    const view=document.getElementById('reef-view');
    const views=[
      [38,-7.67,-15,45,-9.12,-15],
      [40,-8.8,-14.9,46,-9.34,-15],
      [40,-8.5,-15,46,-6.65,-15.6]
    ];
    view.onchange=()=>{
      this.approach=view.value==='approach';
      this.started=null;
      this.closeup=!this.approach && view.selectedIndex>=3;
      this.species=view.selectedIndex-3;
      if(this.closeup || this.approach)return;
      const [x,y,z,tx,ty,tz]=views[view.selectedIndex];
      this.camera.position.set(x,y,z);
      this.camera.lookAt(tx,ty,tz);
    };
    view.onchange();
    const menu = document.getElementById('menu');
    const panel = document.getElementById('reef-review');
    const open = document.getElementById('reef-open');
    const before = document.getElementById('reef-before');
    const after = document.getElementById('reef-after');
    const choose = enabled => {
      strength.value = enabled ? 1 : 0;
      before.setAttribute('aria-pressed', String(!enabled));
      after.setAttribute('aria-pressed', String(enabled));
    };
    const toggle = active => {
      this.started=null;
      choose(true);
      panel.hidden = !active;
      panel.style.visibility='';
      menu.hidden = active;
      changeMode(active);
      (active ? after : open).focus({preventScroll:true});
    };
    open.disabled = false;
    open.addEventListener('click', async () => {
      open.disabled = true;
      try {
        await prepare();
        if (!menu.hidden) toggle(true);
      } catch (error) {
        console.error(error);
        const message = document.getElementById('load-error');
        message.hidden = false;
        message.textContent = 'Não foi possível carregar a comparação do recife.';
      } finally {
        open.disabled = false;
      }
    });
    before.addEventListener('click', () => choose(false));
    after.addEventListener('click', () => choose(true));
    document.getElementById('reef-close').addEventListener('click', () => toggle(false));
    window.addEventListener('keydown', event => {
      if (panel.hidden || event.repeat) return;
      if (event.code === 'Escape') toggle(false);
      if(event.code==='KeyH')panel.style.visibility=panel.style.visibility?'':'hidden';
      if (event.target!==view && (event.code === 'ArrowLeft' || event.code === 'ArrowRight')) {
        event.preventDefault();
        const enable = event.code === 'ArrowRight';
        choose(enable);
        (enable ? after : before).focus();
      }
    });
  }

  frame() {
    if (this.camera.aspect !== this.baseCamera.aspect) {
      this.camera.aspect = this.baseCamera.aspect;
      this.camera.updateProjectionMatrix();
    }
    return this.camera;
  }
}
