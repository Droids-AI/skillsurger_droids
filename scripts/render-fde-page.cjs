// Produce real HTML metadata/content for social crawlers that do not run JS.
const fs=require('node:fs');
const path=require('node:path');
const {buildSync}=require('esbuild');
fs.mkdirSync('artifacts',{recursive:true});
const output=path.resolve('artifacts/fde-render.cjs');
buildSync({stdin:{contents:`import React from 'react';
import { renderToString } from 'react-dom/server';
import { HelmetProvider } from 'react-helmet-async';
import FDECourse from './src/pages/FDECourse';
import FDECohort from './src/pages/FDECohort';
const pages = { course: FDECourse, cohort: FDECohort };
export function render(name) {
 const Page = pages[name];
 const context = {};
 const body = renderToString(<HelmetProvider context={context}><Page /></HelmetProvider>);
 const head = context.helmet;
 return { body, head: head.title.toString() + head.meta.toString() + head.link.toString() + head.script.toString() };
}`,resolveDir:process.cwd(),loader:'jsx'},outfile:output,bundle:true,platform:'node',format:'cjs',jsx:'automatic',external:['react','react-dom/server','react-helmet-async','lucide-react'],logLevel:'silent'});
const {render}=require(output);
const template=fs.readFileSync('dist/index.html','utf8')
  .replace(/<title>[\s\S]*?<\/title>/g,'').replace(/<meta\b[^>]*data-rh="true"[^>]*>/g,'').replace(/<link\b[^>]*data-rh="true"[^>]*>/g,'')
  // Homepage JSON-LD must not describe these routes.
  .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g,'');
for(const [name,route] of [['course','courses/forward-deployed-ai-engineer'],['cohort','fde-cohort']]){
  const {head,body}=render(name);
  const html=template.replace('</head>',()=>head+'\n</head>').replace('<div id="root"></div>',()=>'<div id="root">'+body+'</div>');
  if(!html.includes(body))throw new Error('Could not place prerendered content for /'+route);
  let page=html;
  // Text-only landing page: styles ship inside the HTML so the first paint does not wait for a second download.
  if(name==='cohort'){
    page=html.replace(/<link rel="stylesheet"[^>]*href="(\/assets\/css\/[^"]+)"[^>]*>/,(_,href)=>'<style>'+fs.readFileSync('dist'+href,'utf8')+'</style>');
    if(page===html)throw new Error('Could not inline styles for /'+route);
    // Heading font travels in the HTML too, so headings do not repaint when it arrives.
    const styled=page;
    page=page.replace(/url\(["']?\/fonts\/bricolage-grotesque\.woff2["']?\)/,()=>'url(data:font/woff2;base64,'+fs.readFileSync('public/fonts/bricolage-grotesque.woff2','base64')+')');
    if(page===styled)throw new Error('Could not inline the heading font for /'+route);
  }
  fs.mkdirSync('dist/'+route,{recursive:true});
  fs.writeFileSync('dist/'+route+'/index.html',page);
}
console.log('Generated FDE course and cohort static HTML with route-specific SEO/OG and full content.');
