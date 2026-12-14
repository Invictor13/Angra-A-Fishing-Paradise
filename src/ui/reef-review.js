export class ReefReview {
  constructor(baseCamera, strength, prepare, changeMode) {
    this.camera = baseCamera.clone(false);
    this.baseCamera = baseCamera;
    this.camera.position.set(37.5,-7.5,-12.5);
    this.camera.lookAt(44,-10.15,-15.5);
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
      choose(true);
      panel.hidden = !active;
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
      if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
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
