import {species} from './species.js';

export const upgrades=[
  {id:'tank',name:'Cilindro',values:[150,195,240],unit:'s de ar'},
  {id:'fins',name:'Nadadeiras',values:[100,115,130],unit:'% de velocidade'},
  {id:'light',name:'Lanterna',values:[100,140,185],unit:'% de intensidade'},
];

export function progress(records){
  let catches=0,known=0,bonus=0;
  for(const fish of species){
    const count=records[fish.id]?.count??0;
    catches+=count;
    if(count){
      known++;
      bonus+=fish.rarity==='Lendário'?50:fish.rarity?25:10;
    }
  }
  const xp=catches*10+bonus+(records.discoveries?.length??0)*5+Math.min(records.photos??0,10)*3;
  return {catches,known,xp,level:1+Math.floor(xp/30),available:Math.floor(xp/30)-upgrades.reduce((sum,u)=>sum+(records.mods?.[u.id]??0),0)};
}

export function improve(records,id){
  const spec=upgrades.find(u=>u.id===id);
  const tier=records.mods?.[id]??0;
  if(!spec || tier>=spec.values.length-1 || progress(records).available<1)return false;
  records.mods??={};
  records.mods[id]=tier+1;
  return true;
}

export function addCatch(records,fish,location){
  const r=records[fish.id]??={count:0,first:location};
  r.count++;
  r.kept=(r.kept??0)+1;
  if(fish.kilograms>(r.best??0)){
    r.best=fish.kilograms;
    r.recordAt=location;
  }
  if(fish.cm>(r.longest??0)){
    r.longest=fish.cm;
    r.longestAt=location;
  }
}
