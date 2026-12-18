import igrejinha from './thumbs/igrejinha.jpg';
import recife from './thumbs/recife.jpg';
import estacas from './thumbs/estacas.jpg';
import banco from './thumbs/banco.jpg';
import ilhaVelha from './thumbs/ilha-velha.jpg';
import lago from './thumbs/lago.jpg';
import cachoeira from './thumbs/cachoeira.jpg';
import rio from './thumbs/rio.jpg';

const THUMBS = [
  ['Igrejinha', igrejinha],
  ['Ilha Velha', ilhaVelha],
  ['Cachoeira', cachoeira],
  ['Lago', lago],
  ['Rio', rio],
  ['Estacas', estacas],
  ['píer', estacas],
  ['Banco de areia', banco],
  ['Recife', recife],
];

export function placeThumbnail(name) {
  const key = name || '';
  if (key.includes('Rio') && key.includes('Ilha Velha')) return rio;
  for (const [token, src] of THUMBS) {
    if (key.includes(token)) return src;
  }
  return recife;
}
