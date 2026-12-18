import bananeiraAsset from '../../../modelos/Natureza/arvores/bananeira/bananeira.glb';
import palmeiraAsset from '../../../modelos/Natureza/arvores/palmeira/palmeira.glb';
import arvoreCopaAsset from '../../../modelos/Natureza/arvores/arvore-copa/arvore-copa.glb';
import restingaAsset from '../../../modelos/Natureza/arbustos/restinga/restinga.glb';
import heliconiaAsset from '../../../modelos/Natureza/arbustos/heliconia/heliconia.glb';
import tufoGramaAsset from '../../../modelos/Natureza/gramas/tufo-grama/tufo-grama.glb';
import pedraPraiaAsset from '../../../modelos/Natureza/pedras/pedra-praia/pedra-praia.glb';
import pedraGranitoAsset from '../../../modelos/Natureza/pedras/pedra-granito/pedra-granito.glb';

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
  ['bananeira', { asset: bananeiraAsset, meta: { ...bananeiraMeta, usarTint: false, materialCompartilhado: false } }],
  ['palmeira', { asset: palmeiraAsset, meta: { ...palmeiraMeta, usarTint: true, materialCompartilhado: true } }],
  ['arvore-copa', { asset: arvoreCopaAsset, meta: { ...arvoreCopaMeta, usarTint: true, materialCompartilhado: true } }],
  ['amendoeira', { asset: null, meta: amendoeiraMeta }],
  ['manaca', { asset: null, meta: manacaMeta }],
  ['restinga', { asset: restingaAsset, meta: { ...restingaMeta, usarTint: true, materialCompartilhado: true } }],
  ['heliconia', { asset: heliconiaAsset, meta: { ...heliconiaMeta, usarTint: true, materialCompartilhado: true } }],
  ['tufo-grama', { asset: tufoGramaAsset, meta: { ...tufoGramaMeta, usarTint: true, materialCompartilhado: true } }],
  ['pedra-praia', { asset: pedraPraiaAsset, meta: { ...pedraPraiaMeta, usarTint: true, materialCompartilhado: true } }],
  ['pedra-granito', { asset: pedraGranitoAsset, meta: { ...pedraGranitoMeta, usarTint: true, materialCompartilhado: true } }],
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
