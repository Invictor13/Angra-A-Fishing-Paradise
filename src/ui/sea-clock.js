import { climates } from '../world/weather.js';

export function installClock(journal,weather){
  const el=id=>document.getElementById(id);
  const clock=el('sea-clock'), slider=el('clock-minute'), fixed=el('clock-lock');
  const climate=el('climate'), sea=el('sea-state');
  for(const name of Object.keys(climates))climate.add(new Option(name,name));
  const settings=journal.records.weather;
  if(settings){
    if(Object.hasOwn(climates,settings.climate))weather.climate=settings.climate;
    if([0,.35,.68,1].includes(settings.sea))weather.sea=settings.sea;
    if(Number.isFinite(settings.hour))weather.setHour(settings.hour,settings.fixed);
  }
  function sync(){
    const minute=Math.round(weather.hour*60)%1440;
    slider.value=minute;
    el('clock-face').textContent=[Math.floor(minute/60),minute%60].map(v=>String(v).padStart(2,'0')).join(':');
    el('clock-sky').textContent=weather.current;
    fixed.checked=weather.fixed!==null;
    climate.value=weather.climate;
    sea.value=String(weather.sea);
  }
  function edit(){
    weather.climate=climate.value;
    weather.sea=Number(sea.value);
    weather.setHour(Number(slider.value)/60,fixed.checked);
    sync();
  }
  function save(){
    journal.records.weather={hour:weather.hour,fixed:fixed.checked,climate:weather.climate,sea:weather.sea};
    journal.save();
  }
  slider.oninput=edit;
  slider.onchange=save;
  for(const control of [climate,sea,fixed])control.onchange=()=>{edit();save();};
  el('clock-auto').onclick=()=>{
    fixed.checked=false;
    climate.value='Auto';
    sea.value='-1';
    edit();save();
  };
  clock.ontoggle=()=>journal.panel.classList.toggle('preview',clock.open);
  journal.panel.addEventListener('close',()=>{clock.open=false;});
  journal.panel.querySelector('#log-nav').addEventListener('click',()=>{clock.open=false;});
  sync();
  return {sync,get preview(){return clock.open && journal.page==='inventory';}};
}
