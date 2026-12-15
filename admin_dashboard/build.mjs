import {cp,mkdir,rm,writeFile} from 'node:fs/promises';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
await rm('dist',{recursive:true,force:true});
await mkdir('dist/vendor',{recursive:true});
await mkdir('dist/js',{recursive:true});
await cp('css','dist/css',{recursive:true});
for(const file of ['api.js','auth.js']) await cp('js/'+file,'dist/js/'+file);
await cp('node_modules/leaflet/dist','dist/vendor/leaflet',{recursive:true});
await cp('node_modules/chart.js/dist/chart.umd.js','dist/vendor/chart.js');
const css=await postcss([tailwind({content:['./index.html','./src/**/*.jsx'],darkMode:'class',theme:{extend:{colors:{'masari-blue':'#1e3a8a','masari-sky':'#38bdf8','masari-dark':'#0f172a','masari-darker':'#020617','masari-gray':'#1e293b','masari-light':'#f1f5f9'},fontFamily:{sans:['Noto Sans Arabic','sans-serif']}}}})]).process('@tailwind base;@tailwind components;@tailwind utilities;',{from:undefined});
await writeFile('dist/css/utilities.css',css.css);
await build({entryPoints:['src/main.jsx'],bundle:true,minify:true,outfile:'dist/js/admin.bundle.js',
  define:{'process.env.NODE_ENV':'"production"','process.env.MASARI_TILE_URL':JSON.stringify(process.env.MASARI_TILE_URL || '')}});
await cp('index.html','dist/index.html');
