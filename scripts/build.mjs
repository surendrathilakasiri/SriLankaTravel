import { readFile, writeFile, mkdir, copyFile, rm, realpath } from 'node:fs/promises';
import path from 'node:path';

export const pages = ['index.html','destinations.html','experiences.html','itineraries.html','booking.html','contact.html','culture.html','food.html','practical.html','privacy.html','terms.html','my-trips.html','live-updates.html','submit-update.html','admin-updates.html','admin-contacts.html','sigiriya.html','ella.html','galle.html','kandy.html','yala.html'];
const root = process.cwd();
const output = path.join(root, 'dist');
// dist is generated only; no source files or personal documents are removed.
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
const copied = new Set();
async function publish(file) {
  if (copied.has(file)) return;
  const allowed = pages.includes(file) || file === 'favicon.ico' || file === 'sitemap.xml' || file === 'robots.txt' || /^(assets|images)\/[\w./ -]+\.(css|js|jpe?g|png|webp|avif|svg|gif|woff2?)$/i.test(file);
  if (!allowed || file.split('/').includes('..')) throw new Error(`Unapproved public file: ${file}`);
  const source = path.join(root, file);
  if (!(await realpath(source)).startsWith(root + path.sep)) throw new Error(`External file: ${file}`);
  copied.add(file);
  await mkdir(path.dirname(path.join(output,file)), { recursive: true });
  await copyFile(source,path.join(output,file));
  // Add self-referencing canonical URLs to public HTML pages missing one.
  // Avoid adding indexable canonicals to personal/admin utility pages.
  if (file.endsWith('.html') && !/^(admin-|my-trips|submit-update)/.test(file)) {
    const html = await readFile(source, 'utf8');
    if (!/<link\\s+[^>]*rel=["']canonical["']/i.test(html)) {
      const url = file === 'index.html' ? 'https://www.srilankatravelers.com/' : 'https://www.srilankatravelers.com/' + file;
      await writeFile(path.join(output,file), html.replace(/<\/head>/i, '  <link rel="canonical" href="' + url + '">\\n</head>'));
    }
  }
  if (!/\.(html|css|js)$/.test(file)) return;
  const text = await readFile(source,'utf8');
  const refs = new Set([...text.matchAll(/(?:["'(=])\/?((?:assets|images)\/[\w./ -]+\.(?:css|js|jpe?g|png|webp|avif|svg|gif|woff2?))/gi)].map(m=>m[1]));
  for (const ref of refs) await publish(ref);
}
for (const page of pages) await publish(page);
await publish('favicon.ico');
await publish('sitemap.xml');
await publish('robots.txt');
console.log(`Published ${copied.size} approved website files to dist; no PDFs, source APIs, tests, or credentials.`);
