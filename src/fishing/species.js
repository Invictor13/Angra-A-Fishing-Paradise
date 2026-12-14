import { activity } from './tackle.js';
export const species = [
  { id: 'Carapau', name: 'Carapau', weight: 32, mass: [.24, .78], window: 1.32, power: .24, tempo: 3.7, stamina: .14 },
  { id: 'Sargo', name: 'Sargo', weight: 23, mass: [.38, 1.5], window: 1.11, power: .29, tempo: 2.3, stamina: .115 },
  { id: 'Robalo', name: 'Robalo', weight: 20, mass: [.75, 3.2], window: .96, power: .33, tempo: 3.1, stamina: .099 },
  { id: 'Parati', name: 'Parati', weight: 16, mass: [.30, 1.28], window: .91, power: .27, tempo: 4.5, stamina: .106 },
  { id: 'Garoupa', name: 'Garoupa', weight: 9, mass: [1.5, 6.4], window: .87, power: .41, tempo: 1.85, stamina: .085 },
  {id:'DouradoMar',name:'Dourado-do-mar',rarity:'Raro',weight:1.55,mass:[4,12],window:.83,power:.49,tempo:3.8,stamina:.073},
  {id:'Fantasma',name:'Fantasma da Bonfim',rarity:'Lendário',weight:.32,mass:[8,18],window:.77,power:.54,tempo:2.5,stamina:.063},
];

export function chooseSpecies(random, nearSchool, preferred, bait, weather) {
  const weight = fish => {
    const favored=bait?.fav.includes(fish.id);
    const climate=activity(fish.id,weather);
    const bonus=fish.rarity ? Math.max(.14, .48+climate) : 1+.44*climate;
    const school=nearSchool && ['Carapau','DouradoMar'].includes(fish.id);
    return fish.weight*bonus*(favored?3.6:1)*(school?1.65:1)*(fish.id===preferred?2.3:1);
  };
  let pick=random()*species.reduce((sum,f)=>sum+weight(f),0);
  return species.find(f=>(pick-=weight(f))<0)??species.at(-1);
}
