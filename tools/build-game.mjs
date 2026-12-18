import {createRequire} from 'node:module';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,relative,resolve,sep} from 'node:path';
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
  builder.onResolve({filter:/modelos\/Natureza\/.*\.glb$/},({path:spec,importer})=>{
    const resolved=resolve(dirname(importer),spec);
    if(!existsSync(resolved))return {path:spec,namespace:'natureza-missing'};
  });
  builder.onLoad({filter:/.*/,namespace:'natureza-missing'},()=>({contents:'export default null;',loader:'js'}));
  builder.onLoad({filter:/\.(glb|bin|jpg|webp)$/},({path})=>{
    const id=relative(process.cwd(),path).split(sep).join('/');
    const image=/\.(jpg|webp)$/.test(id);
    const pack=image?'textures':id.endsWith('igreja-bonfim-modulo.glb')?'island':
      id.includes('/Peixes/')?'fauna':id.includes('/Natureza/')?'natureza':'environment';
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
const binaryPacks=new Map();
for(const [pack,entries] of [...packs].sort(([a],[b])=>a.localeCompare(b))){
  const sorted=[...entries].sort(([a],[b])=>a<b?-1:a>b?1:0);
  outputs.set(pack,Buffer.from('globalThis.__angraPacks.'+pack+'='+JSON.stringify(sorted)+';\n'));
  // Binary twin of the pack for the web: [u32 header length][JSON index][payloads].
  // Payloads stay gzip-compressed, but there is no base64 (+33%) and no giant
  // JS string for the browser to parse on the main thread. The .js pack remains
  // as the file:// fallback, where fetch() of local files is blocked.
  if(pack!=='textures'){
    const index=[];const chunks=[];let offset=0;
    for(const [id,data] of sorted){
      const payload=Buffer.from(data,'base64');
      index.push({id,offset,length:payload.length});
      chunks.push(payload);offset+=payload.length;
    }
    const header=Buffer.from(JSON.stringify(index));
    const prefix=Buffer.alloc(4);prefix.writeUInt32LE(header.length);
    binaryPacks.set(pack,Buffer.concat([prefix,header,...chunks]));
  }
}
outputs.set('game',game.outputFiles[0].contents);
const manifest=[];
for(const [name,data] of outputs){
  if(data.length>=50*1024*1024)throw Error(name+' exceeds 50 MiB');
  const hash=createHash('sha256').update(data).digest('hex').slice(0,16);
  const entry={name,bytes:data.length,url:'./play/'+name+'.js?v='+hash};
  const bin=binaryPacks.get(name);
  if(bin){
    const binHash=createHash('sha256').update(bin).digest('hex').slice(0,16);
    entry.binBytes=bin.length;
    entry.binUrl='./play/'+name+'.bin?v='+binHash;
  }
  manifest.push(entry);
}
const intro=await build({...options,entryPoints:['src/intro.js'],define:{ANGRA_FILES:JSON.stringify(manifest)}});
outputs.set('intro',intro.outputFiles[0].contents);
for(const [name,data] of outputs){
  writeFileSync('play/'+name+'.js',data);
  console.log(name,data.length);
}
for(const [name,data] of binaryPacks){
  writeFileSync('play/'+name+'.bin',data);
  console.log(name+'.bin',data.length);
}
