import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {relative,sep} from 'node:path';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';

// Resolve the API next to the selected esbuild binary or in the project.
const compiler=process.argv[2];
let api;
try { api=createRequire(compiler).resolve('esbuild'); }
catch { api=createRequire(import.meta.url).resolve('esbuild'); }
process.env.ESBUILD_BINARY_PATH=compiler;
const {build}=createRequire(import.meta.url)(api);
const options={bundle:true,minify:true,format:'iife',target:'es2020',
  tsconfig:'jsconfig.json',legalComments:'eof',write:false};
const packs=new Map();
const resources={name:'angra-resources',setup(builder){
  builder.onLoad({filter:/\.(glb|bin|jpg|webp)$/},({path})=>{
    const id=relative(process.cwd(),path).split(sep).join('/');
    const image=/\.(jpg|webp)$/.test(id);
    const pack=image?'textures':id.endsWith('igreja-bonfim-modulo.glb')?'island':
      id.includes('/Peixes/')?'fauna':'environment';
    if(!packs.has(pack))packs.set(pack,new Map());
    const raw=readFileSync(path);
    const data=image?'data:image/'+(id.endsWith('.webp')?'webp':'jpeg')+';base64,'+raw.toString('base64'):
      gzipSync(raw,{level:9}).toString('base64');
    packs.get(pack).set(id,data);
    // On Pages the original image is already a cacheable, compressed file.
    const hash=createHash('sha256').update(raw).digest('hex').slice(0,16);
    const url='./'+id.split('/').map(encodeURIComponent).join('/')+'?v='+hash;
    const source=image?'location.protocol!=="file:" ? '+JSON.stringify(url)+' : ':'';
    return {contents:'export default '+source+'globalThis.__angraAssets['+JSON.stringify(id)+'];',loader:'js'};
  });
}};
const game=await build({...options,entryPoints:['src/main.js'],plugins:[resources]});
const outputs=new Map();
for(const [pack,entries] of [...packs].sort(([a],[b])=>a.localeCompare(b))){
  const sorted=[...entries].sort(([a],[b])=>a<b?-1:a>b?1:0);
  outputs.set(pack,Buffer.from('globalThis.__angraPacks.'+pack+'='+JSON.stringify(sorted)+';\n'));
}
outputs.set('game',game.outputFiles[0].contents);
const manifest=[];
for(const [name,data] of outputs){
  if(data.length>=50*1024*1024)throw Error(name+' exceeds 50 MiB');
  const hash=createHash('sha256').update(data).digest('hex').slice(0,16);
  manifest.push({name,bytes:data.length,url:'./play/'+name+'.js?v='+hash});
}
const intro=await build({...options,entryPoints:['src/intro.js'],define:{ANGRA_FILES:JSON.stringify(manifest)}});
outputs.set('intro',intro.outputFiles[0].contents);
for(const [name,data] of outputs){
  writeFileSync('play/'+name+'.js',data);
  console.log(name,data.length);
}
