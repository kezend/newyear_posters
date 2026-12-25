import {build} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';

// GitHub Pages serves the committed files directly. Keep a single request for
// the renderer and its dependencies. The vision worker is loaded on demand.
const {outputFiles:[bundle]}=await build({
  entryPoints:['src/app.js'],bundle:true,format:'esm',platform:'browser',
  target:'es2022',charset:'utf8',minify:true,write:false,legalComments:'inline'
});
// Three.js embeds multiline shader sources with a few trailing spaces.
const renderer=Buffer.from(bundle.text.replace(/[ \t]+$/gm,''));
const revision=bytes=>createHash('sha256').update(bytes).digest('hex').slice(0,12);
const css=await readFile('style.css');
const html=await readFile('index.html','utf8');
const next=html.replace(/\.\/gallery\.min\.js(?:\?v=[a-f0-9]+)?/, './gallery.min.js?v='+revision(renderer))
  .replace(/\.\/style\.css(?:\?v=[a-f0-9]+)?/, './style.css?v='+revision(css));
if(!next.includes('gallery.min.js?v='+revision(renderer)))throw Error('Missing gallery script');
await writeFile('gallery.min.js',renderer);
if(next!==html)await writeFile('index.html',next);
console.log('Renderer (gzip):',gzipSync(renderer).length,'bytes');
