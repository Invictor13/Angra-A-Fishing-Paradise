export const baits = [
  {name:'Camarão', fav:['Sargo','Robalo'], action:.9},
  {name:'Massa', fav:['Parati','Carapau'], action:.6},
  {name:'Sardinha', fav:['Garoupa','DouradoMar'], action:1},
  {name:'Isca de meia-água', fav:['Robalo','Fantasma'], action:1.4},
];
export const lines = [
  {name:'Fluorcarbono · discreta', attraction:.09, load:1.12, reserve:7, color:'#bdedec'},
  {name:'Multifilamento · resistente', attraction:-.04, load:.82, reserve:12, color:'#efd995'},
];
export const reels = [
  {name:'Costeiro · rápido', speed:1.21, drag:1, reach:14.2},
  {name:'Oceânico · freio suave', speed:.96, drag:.74, reach:18},
];
export function rig({bait=0,line=0,reel=0}={}){
  return {bait:baits[bait]??baits[0],line:lines[line]??lines[0],reel:reels[reel]??reels[0]};
}
export function activity(id,{daylight=1,twilight=0,rain=0}={}){
  switch(id){
    case 'Fantasma':return 1-daylight+.6*twilight+.4*rain;
    case 'DouradoMar':return daylight-.85*rain;
    case 'Robalo':return .75*rain+.65*twilight;
    case 'Garoupa':return .65*(1-daylight)+.25*rain;
    default:return .45*daylight-.55*rain;
  }
}
