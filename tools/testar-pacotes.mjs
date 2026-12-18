import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';

const intro=readFileSync('play/intro.js','utf8');
const seen=new Set();
let total=Buffer.byteLength(intro);
for(const name of ['game','island','environment','natureza','textures','fauna','chapel']){
  const bytes=readFileSync('play/'+name+'.js');
  total+=bytes.length;
  assert(bytes.length<50*1024*1024,name);
  if(name==='chapel')continue;
  const hash=createHash('sha256').update(bytes).digest('hex').slice(0,16);
  assert(intro.includes(name+'.js?v='+hash),name+' manifest');
  if(name==='game')continue;
  const prefix='globalThis.__angraPacks.'+name+'=';
  const script=bytes.toString().trim();
  assert(script.startsWith(prefix));
  for(const [path,data] of JSON.parse(script.slice(prefix.length,-1))){
    assert(!seen.has(path),path);
    seen.add(path);
    const decoded=name==='textures'?Buffer.from(data.split(',')[1],'base64'):
      gunzipSync(Buffer.from(data,'base64'));
    assert(decoded.equals(readFileSync(path)),path);
  }
}
assert(seen.size>0);
console.log({resources:seen.size,total});
