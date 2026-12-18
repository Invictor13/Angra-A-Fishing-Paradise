import bananeiraAsset from '../../../modelos/Natureza/arvores/bananeira/bananeira.glb';
import bananeiraMeta from '../../../modelos/Natureza/arvores/bananeira/modelo.json';
import palmeiraMeta from '../../../modelos/Natureza/arvores/palmeira/modelo.json';
import arvoreCopaMeta from '../../../modelos/Natureza/arvores/arvore-copa/modelo.json';
import amendoeiraMeta from '../../../modelos/Natureza/arvores/amendoeira/modelo.json';
import manacaMeta from '../../../modelos/Natureza/arvores/manaca/modelo.json';
import restingaMeta from '../../../modelos/Natureza/arbustos/restinga/modelo.json';
import heliconiaMeta from '../../../modelos/Natureza/arbustos/heliconia/modelo.json';
import tufoGramaMeta from '../../../modelos/Natureza/gramas/tufo-grama/modelo.json';
import pedraPraiaMeta from '../../../modelos/Natureza/pedras/pedra-praia/modelo.json';
import pedraGranitoMeta from '../../../modelos/Natureza/pedras/pedra-granito/modelo.json';

/**
 * Catálogo central de espécies de natureza.
 * Metadados são importados diretamente dos `modelo.json` em `modelos/Natureza/`.
 */
export const NATUREZA = new Map([
  ['bananeira', { asset: bananeiraAsset, meta: { ...bananeiraMeta, usarTint: false } }],
  ['palmeira', { asset: null, meta: palmeiraMeta }],
  ['arvore-copa', { asset: null, meta: arvoreCopaMeta }],
  ['amendoeira', { asset: null, meta: amendoeiraMeta }],
  ['manaca', { asset: null, meta: manacaMeta }],
  ['restinga', { asset: null, meta: restingaMeta }],
  ['heliconia', { asset: null, meta: heliconiaMeta }],
  ['tufo-grama', { asset: null, meta: tufoGramaMeta }],
  ['pedra-praia', { asset: null, meta: pedraPraiaMeta }],
  ['pedra-granito', { asset: null, meta: pedraGranitoMeta }],
]);

/** Mapeamento dos IDs legados usados nos geradores de distribuição para os IDs oficiais do catálogo. */
export const ALIASES = {
  banana: 'bananeira',
  palm: 'palmeira',
  tree: 'arvore-copa',
  scrub: 'heliconia',
  grass: 'tufo-grama',
  restinga: 'restinga',
  shoreStones: 'pedra-praia',
};

export function resolveNatureId(kind) {
  return ALIASES[kind] ?? kind;
}
