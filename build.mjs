import {cpSync as copy, mkdirSync} from 'node:fs'
mkdirSync('dist',{recursive:true})
copy('src','dist',{recursive:true})
function asset(name,path){copy('node_modules/'+path,'dist/'+name,{recursive:true})}
for(const name of ['pdf','pdf.worker']) asset(name+'.mjs','pdfjs-dist/legacy/build/'+name+'.min.mjs')
for(const name of ['cmaps','standard_fonts']) asset(name,'pdfjs-dist/'+name)
asset('writer.js','pdf-lib/dist/pdf-lib.min.js')
asset('sans.woff2','@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2')
for(const style of ['italic','normal'])asset(style+'.woff2','@fontsource/instrument-serif/files/instrument-serif-latin-400-'+style+'.woff2')
for(const icon of ['upload','lock-keyhole','chevrons-left-right','circle-help','download','x','undo-2'])asset(icon+'.svg','lucide-static/icons/'+icon+'.svg')
for(const pkg of ['pdfjs-dist','pdf-lib','@fontsource-variable/dm-sans','@fontsource/instrument-serif','lucide-static'])asset(pkg.split('/').pop()+'-license.txt',pkg+'/LICENSE'+(pkg==='pdf-lib'?'.md':''))
