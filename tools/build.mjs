// npm install, then: npm run build     src/ -> index.html, game.js and the one-file REMIX-RUN.html
import * as es from 'esbuild';import fs from 'fs';
const r=await es.build({entryPoints:['src/game.js'],bundle:true,minify:true,format:'iife',target:'es2020',write:false,charset:'utf8',legalComments:'eof'});
const code=r.outputFiles[0].text,html=fs.readFileSync('src/index.html','utf8'),lic=fs.readFileSync('LICENSE.txt','utf8').replace(/--/g,'- -');
const safe=s=>s.replace(/<\/script/gi,'<\\/script').replace(/<!--/g,'<\\!--');
fs.writeFileSync('game.js',code);fs.writeFileSync('index.html',html.replace('<!--SCRIPTS-->',()=>'<script src="game.js"></script>'));
const data=fs.readdirSync('data').map(f=>`<script>${safe(fs.readFileSync('data/'+f,'utf8'))}</script>`).join('\n');
fs.writeFileSync('REMIX-RUN.html',html.replace('<!doctype html>',()=>`<!doctype html>\n<!--\n${lic}\n-->`).replace('href="LICENSE.txt"','href="https://viralpubliclicense.org"').replace('<!--SCRIPTS-->',()=>`${data}\n<script>${safe(code)}</script>`));
