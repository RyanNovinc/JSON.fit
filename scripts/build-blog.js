/*
 * build-blog.js
 *
 * Single source of truth: posts.json
 * On each run this script:
 *   1. Works out "today" in your local timezone (Australia/Canberra).
 *   2. For every post whose date has arrived, makes sure its HTML file lives
 *      in blog/. If the file is still sitting in upcoming-blogs/, it moves it.
 *   3. Regenerates the post list and the JSON-LD schema inside blog.html,
 *      including ONLY posts whose date has arrived, newest first.
 *   4. Adds each due post to sitemap.xml and to the "## Blog posts" list in
 *      llms-full.txt if it is not there yet. Posts that are not due are never
 *      written to either file.
 *
 * Scheduling a post: write it to upcoming-blogs/<slug>.html with the
 * SCHEDULED_NOINDEX line below in its <head>, and add it to posts.json with
 * its future date. On that date the scheduled workflow
 * (.github/workflows/publish-blog.yml) runs this script, which moves the file
 * to blog/, takes the noindex line out and lists it everywhere. Until then the
 * file is reachable only by its direct upcoming-blogs/ address and tells
 * search engines not to index it.
 *
 * It only edits the regions between the marker comments in blog.html, so the
 * nav, styles and footer stay hand-editable. Running it with no due changes
 * produces an identical file (nothing for git to commit).
 *
 * "noindex": true on a post (posts.json) keeps it on the blog page but out of
 * sitemap.xml and llms-full.txt (taken out if it is there). Its HTML carries
 * <meta name="robots" content="noindex,follow">. Used for the old
 * bring-your-own-AI posts, which no longer describe the app.
 */

const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const TZ = 'Australia/Canberra';
const SITE_URL = 'https://getcoast.fit';
const PENDING_DIR = 'upcoming-blogs'; // where unpublished finished posts wait
const LIVE_DIR = 'blog';              // where published posts live
// The line a waiting post carries in its <head>; removed when it is published.
const SCHEDULED_NOINDEX = /^[ \t]*<meta name="robots" content="noindex">[ \t]*<!-- SCHEDULED[^>]*-->[ \t]*\r?\n/m;

function todayInTZ(tz) {
  // en-CA formats as YYYY-MM-DD, which sorts and compares correctly as a string
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function prettyDate(iso) {
  const months = ['January','February','March','April','May','June',
                  'July','August','September','October','November','December'];
  const [y, m, d] = iso.split('-').map(Number);
  return `${months[m - 1]} ${d}, ${y}`;
}

function replaceBetween(src, name, content) {
  const re = new RegExp(`(<!-- ${name}:START -->)[\\s\\S]*?(<!-- ${name}:END -->)`);
  if (!re.test(src)) throw new Error(`Markers for "${name}" not found in blog.html`);
  return src.replace(re, `$1\n${content}\n    $2`);
}

// BLOG_TODAY=YYYY-MM-DD overrides the date, for testing a future publish day
// on a copy of the site. The workflow never sets it.
const today = process.env.BLOG_TODAY || todayInTZ(TZ);
const posts = JSON.parse(fs.readFileSync(path.join(ROOT, 'posts.json'), 'utf8'));

// --- 1 & 2: publish files that are due ---
let moved = 0;
for (const p of posts) {
  if (p.date <= today) {
    const livePath = path.join(ROOT, LIVE_DIR, `${p.slug}.html`);
    const pendingPath = path.join(ROOT, PENDING_DIR, `${p.slug}.html`);
    if (!fs.existsSync(livePath) && fs.existsSync(pendingPath)) {
      fs.mkdirSync(path.dirname(livePath), { recursive: true });
      const page = fs.readFileSync(pendingPath, 'utf8').replace(SCHEDULED_NOINDEX, '');
      fs.writeFileSync(livePath, page);
      fs.unlinkSync(pendingPath);
      if (fs.readdirSync(path.dirname(pendingPath)).length === 0) fs.rmdirSync(path.dirname(pendingPath));
      console.log(`Published file: ${p.slug}.html`);
      moved++;
    }
  }
}

// --- 3: build visible list (due posts only, newest first) ---
const live = posts
  .filter(p => p.date <= today)
  .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

const listHtml = live.map(p => `        <a href="${LIVE_DIR}/${p.slug}.html" class="post-link">
            <div class="post-meta">
                <span class="post-date">${prettyDate(p.date)}</span>
                <span class="post-meta-sep">&middot;</span>
                <span class="post-read">${escapeHtml(p.readTime)}</span>
            </div>
            <div class="post-title">${escapeHtml(p.title)}</div>
            <div class="post-desc">${escapeHtml(p.description)}</div>
        </a>`).join('\n\n');

const schema = {
  '@context': 'https://schema.org',
  '@type': 'Blog',
  name: 'Coast Blog',
  description: 'Training and nutrition articles for busy people who want results without making the gym their life.',
  url: `${SITE_URL}/blog.html`,
  publisher: { '@type': 'Organization', name: 'Coast', url: SITE_URL },
  blogPost: live.map(p => ({
    '@type': 'BlogPosting',
    headline: p.title,
    description: p.description,
    url: `${SITE_URL}/${LIVE_DIR}/${p.slug}.html`,
    datePublished: p.date,
    author: { '@type': 'Organization', name: 'Coast' }
  }))
};

const schemaHtml = `<script type="application/ld+json">\n${JSON.stringify(schema, null, 4)}\n    </script>`;

const blogPath = path.join(ROOT, 'blog.html');
let html = fs.readFileSync(blogPath, 'utf8');
html = replaceBetween(html, 'BLOG-SCHEMA', schemaHtml);
html = replaceBetween(html, 'BLOG-LIST', listHtml);
fs.writeFileSync(blogPath, html);

// --- 4: sitemap.xml and llms-full.txt (due posts only, added once) ---
// Oldest first, so that when several are due at once the newest ends on top
// of the llms-full list.
const oldestFirst = live.filter(p => !p.noindex).reverse();
const hidden = posts.filter(p => p.noindex).map(p => `${SITE_URL}/${LIVE_DIR}/${p.slug}.html`);
let listed = 0;

const sitemapPath = path.join(ROOT, 'sitemap.xml');
if (fs.existsSync(sitemapPath)) {
  let sitemap = fs.readFileSync(sitemapPath, 'utf8');
  for (const loc of hidden) {
    sitemap = sitemap.replace(/  <url>\n[\s\S]*?  <\/url>\n/g, (block) => (block.includes(`<loc>${loc}</loc>`) ? '' : block));
  }
  for (const p of oldestFirst) {
    const loc = `${SITE_URL}/${LIVE_DIR}/${p.slug}.html`;
    if (sitemap.includes(`<loc>${loc}</loc>`)) continue;
    if (!fs.existsSync(path.join(ROOT, LIVE_DIR, `${p.slug}.html`))) continue;
    const entry = `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${p.date}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.6</priority>\n  </url>\n`;
    if (!sitemap.includes('</urlset>')) throw new Error('</urlset> not found in sitemap.xml');
    sitemap = sitemap.replace('</urlset>', () => `${entry}</urlset>`);
    listed++;
  }
  fs.writeFileSync(sitemapPath, sitemap);
}

const llmsPath = path.join(ROOT, 'llms-full.txt');
if (fs.existsSync(llmsPath)) {
  let llms = fs.readFileSync(llmsPath, 'utf8');
  llms = llms.split('\n').filter((line) => !hidden.some((url) => line.includes(`(${url})`))).join('\n');
  const heading = '## Blog posts\n\n';
  for (const p of oldestFirst) {
    const url = `${SITE_URL}/${LIVE_DIR}/${p.slug}.html`;
    if (llms.includes(`(${url})`)) continue;
    if (!fs.existsSync(path.join(ROOT, LIVE_DIR, `${p.slug}.html`))) continue;
    if (!llms.includes(heading)) throw new Error('"## Blog posts" not found in llms-full.txt');
    llms = llms.replace(heading, () => `${heading}- [${p.title}](${url}) (${p.date}): ${p.description}\n`);
  }
  fs.writeFileSync(llmsPath, llms);
}

console.log(`Done. Today (${TZ}): ${today}. Visible posts: ${live.length}. Files moved: ${moved}. Sitemap entries added: ${listed}.`);
