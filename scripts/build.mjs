import { readFile, writeFile, mkdir, copyFile, rm, realpath } from 'node:fs/promises';
import path from 'node:path';

export const pages = ['index.html','destinations.html','experiences.html','itineraries.html','booking.html','contact.html','culture.html','food.html','practical.html','privacy.html','terms.html','my-trips.html','live-updates.html','submit-update.html','admin-updates.html','admin-contacts.html','sigiriya.html','ella.html','galle.html','kandy.html','yala.html'];
// Keep ownership verification files published unchanged across deployments.
const verificationFiles = ['google4c96853de613395d.html'];
const root = process.cwd();
const output = path.join(root, 'dist');
// dist is generated only; no source files or personal documents are removed.
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
const copied = new Set();
const canonicalOrigin = 'https://www.srilankatravelers.com';
const sitemap = await readFile(path.join(root, 'sitemap.xml'), 'utf8');
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
if (!sitemapUrls.length || new Set(sitemapUrls).size !== sitemapUrls.length) throw new Error('Missing or duplicate sitemap URLs');
const analyticsPages = new Set(sitemapUrls.map(url => {
  const parsed = new URL(url);
  if (parsed.origin !== canonicalOrigin || parsed.search || parsed.hash) throw new Error('Non-canonical sitemap URL: ' + url);
  const file = parsed.pathname === '/' ? 'index.html' : parsed.pathname.slice(1);
  if (!pages.includes(file) || !file.endsWith('.html') || parsed.pathname === '/index.html') throw new Error('Invalid sitemap page: ' + url);
  return file;
}));
async function publish(file) {
  if (copied.has(file)) return;
  const allowed = pages.includes(file) || verificationFiles.includes(file) || file === 'favicon.ico' || file === 'sitemap.xml' || file === 'robots.txt' || /^(assets|images)\/[\w./ -]+\.(css|js|jpe?g|png|webp|avif|svg|gif|woff2?)$/i.test(file);
  if (!allowed || file.split('/').includes('..')) throw new Error(`Unapproved public file: ${file}`);
  const source = path.join(root, file);
  if (!(await realpath(source)).startsWith(root + path.sep)) throw new Error(`External file: ${file}`);
  copied.add(file);
  await mkdir(path.dirname(path.join(output,file)), { recursive: true });
  await copyFile(source,path.join(output,file));
  if (verificationFiles.includes(file)) return;
  if (file.endsWith('.html')) {
    let html = await readFile(source, 'utf8');
    // Prefer the root URL in navigation, preserving queries and fragment identifiers.
    html = html.replace(/(\bhref=["'])\/?index\.html(?=["'#?])/gi, '$1/');
    if (!/^(admin-|my-trips|submit-update)/.test(file)) {
      const expected = canonicalOrigin + (file === 'index.html' ? '/' : '/' + file);
      const canonicals = [...html.matchAll(/<link\s+[^>]*rel=["']canonical["'][^>]*>/gi)];
      if (!canonicals.length) {
        html = html.replace(/<\/head>/i, '  <link rel="canonical" href="' + expected + '">\n</head>');
      } else if (analyticsPages.has(file) && (canonicals.length !== 1 || !canonicals[0][0].includes('href="' + expected + '"'))) {
        throw new Error('Unexpected canonical for ' + file);
      }
    }
    if (analyticsPages.has(file) || file === 'privacy.html') {
      // Remove the existing unconditional homepage tag; one consent-aware loader per page.
      if (file === 'index.html') {
        const legacy = /<!-- Google tag \(gtag\.js\) -->\s*<script async src="https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-NHQC90HBT6"><\/script>\s*<script>[\s\S]*?gtag\('config', 'G-NHQC90HBT6'\);\s*<\/script>/;
        if (!legacy.test(html)) throw new Error('Legacy GA4 block changed; review before deploying');
        html = html.replace(legacy, '');
      }
      if (/G-NHQC90HBT6|googletagmanager\.com\/gtag\/js|assets\/js\/analytics\.js/i.test(html)) throw new Error('Duplicate or unmanaged analytics tag: ' + file);
      html = html.replace(/<\/head>/i, '  <script src="/assets/js/analytics.js" defer></script>\n</head>');
      if (!html.includes('src="/assets/js/analytics.js"')) throw new Error('Analytics insertion failed: ' + file);
    }
    await writeFile(path.join(output, file), html);
  }
  if (!/\.(html|css|js)$/.test(file)) return;
  const text = await readFile(source,'utf8');
  const refs = new Set([...text.matchAll(/(?:["'(=])\/?((?:assets|images)\/[\w./ -]+\.(?:css|js|jpe?g|png|webp|avif|svg|gif|woff2?))/gi)].map(m=>m[1]));
  for (const ref of refs) await publish(ref);
}
for (const page of pages) await publish(page);
for (const file of verificationFiles) await publish(file);
await publish('assets/js/analytics.js');
await publish('favicon.ico');
await publish('sitemap.xml');
await publish('robots.txt');
console.log(`Published ${copied.size} approved website files to dist; no PDFs, source APIs, tests, or credentials.`);
