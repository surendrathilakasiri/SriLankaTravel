import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
const root = path.resolve('dist');
const files = [];
async function walk(dir) { for (const entry of await readdir(dir,{withFileTypes:true})) { const p=path.join(dir,entry.name); if(entry.isDirectory()) await walk(p); else files.push(p); } }
await walk(root);
let count=0;
for(const file of files) {
  if(/\.(pdf|env|md|mjs)$/i.test(file) || /\/(api|netlify|tests|node_modules)\//.test(file)) throw new Error(`Private/source file published: ${file}`);
  if(!file.endsWith('.html')) continue;
  const html=await readFile(file,'utf8');
  for(const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)) if(!/src=|application\/ld\+json/.test(m[1])) new vm.Script(m[2],{filename:file});
  for(const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    let ref=m[1];
    if(/^(https?:|mailto:|tel:|data:|\$\{)/.test(ref) || ref.includes('${')) continue;
    const [withoutQuery] = ref.split('?');
    const [relative, anchor] = withoutQuery.split('#');
    let destination=relative ? path.resolve(root,relative.replace(/^\//,'')) : file;
    if (destination === root) destination = path.join(root, 'index.html');
    if(!destination.startsWith(root+path.sep) && destination!==root) throw new Error(`Escaping link: ${ref}`);
    try { await stat(destination); } catch { throw new Error(`Broken local link ${path.basename(file)} -> ${ref}`); }
    if(anchor && destination.endsWith('.html')) {
      const target=await readFile(destination,'utf8');
      if(!target.includes(`id="${anchor}"`) && !target.includes(`id='${anchor}'`)) throw new Error(`Missing anchor ${path.basename(file)} -> ${ref}`);
    }
  }
  count++;
}
console.log(`Checked ${count} pages: local links, anchors, script syntax and public-file boundaries.`);

const sitemap = await readFile(path.join(root, 'sitemap.xml'), 'utf8');
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
if (!urls.length || new Set(urls).size !== urls.length) throw new Error('Invalid sitemap');
for (const url of urls) {
  const u = new URL(url);
  if (u.origin !== 'https://www.srilankatravelers.com' || u.search || u.hash || u.pathname === '/index.html') throw new Error('Invalid sitemap URL: ' + url);
  const file = path.join(root, u.pathname === '/' ? 'index.html' : u.pathname.slice(1));
  const html = await readFile(file, 'utf8');
  const tags = [...html.matchAll(/<link\s+[^>]*rel=["']canonical["'][^>]*>/gi)];
  if (tags.length !== 1 || !tags[0][0].includes('href="' + url + '"')) throw new Error('Canonical mismatch: ' + url);
  if ((html.match(/src="\/assets\/js\/analytics\.js"/g) || []).length !== 1 || /googletagmanager\.com\/gtag\/js|G-NHQC90HBT6/.test(html)) throw new Error('Missing or duplicate analytics loader: ' + url);
  if (/\bhref=["']\/?index\.html(?=["'#?])/i.test(html)) throw new Error('Noncanonical homepage link: ' + url);
  if (/<meta[^>]*name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(html)) throw new Error('Sitemap page has noindex: ' + url);
}
new vm.Script(await readFile(path.join(root, 'assets/js/analytics.js'), 'utf8'), {filename:'analytics.js'});
console.log('SEO checks passed for ' + urls.length + ' sitemap pages.');
