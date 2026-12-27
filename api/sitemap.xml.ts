declare const process: { env: Record<string, string | undefined> };
const baseUrl = (process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const anonKey = process.env.VITE_SUPABASE_ANON_KEY || '';
const siteUrl = 'https://www.openleaf.com.ng';
const xmlEscape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export default async function handler(_req: any, res: any) {
  if (!baseUrl || !anonKey) {
    res.status(503).setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.send('Sitemap temporarily unavailable');
  }
  const headers = { apikey: anonKey, Authorization: 'Bearer ' + anonKey };
  const get = async (table: string, query: string) => {
    const response = await fetch(baseUrl + '/rest/v1/' + table + '?' + query, { headers });
    if (!response.ok) throw new Error('Could not load public sitemap records: ' + table + ' (' + response.status + ')');
    return response.json();
  };
  const validDate = (value: unknown) => {
    if (!value) return undefined;
    const date = new Date(String(value));
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  };
  try {
    const [books, articles, jobs, opportunities] = await Promise.all([
      get('books', 'select=id,slug,updated_at&is_published=eq.true&order=updated_at.desc'),
      get('articles', 'select=slug,updated_at,published_at&is_published=eq.true&order=updated_at.desc'),
      get('jobs', 'select=slug,updated_at,published_at&is_published=eq.true&order=updated_at.desc'),
      get('opportunities', 'select=slug,updated_at,deadline,status&is_published=eq.true&status=in.(open,upcoming)&or=(deadline.is.null,deadline.gte.' + new Date().toISOString().slice(0,10) + ')&order=updated_at.desc')
    ]);
    const bookIds = (books || []).map((book: any) => book.id).filter(Boolean);
    let chapters: any[] = [];
    if (bookIds.length) {
      const ids = '(' + bookIds.join(',') + ')';
      chapters = await get('chapters', 'select=book_id,chapter_number,created_at&is_published=eq.true&book_id=in.' + encodeURIComponent(ids) + '&order=chapter_number.asc');
    }
    const urls: Array<{ loc: string; lastmod?: string }> = [
      { loc: siteUrl + '/' },
      { loc: siteUrl + '/books' },
      { loc: siteUrl + '/blog' },
      { loc: siteUrl + '/jobs' },
      { loc: siteUrl + '/opportunities' },
      { loc: siteUrl + '/topics' }
    ];
    const publishedBooks = books || [];
    for (const book of publishedBooks) urls.push({ loc: siteUrl + '/books/' + encodeURIComponent(book.slug), lastmod: validDate(book.updated_at) });
    const slugById = new Map(publishedBooks.map((book: any) => [book.id, book.slug]));
    for (const chapter of chapters || []) {
      const slug = slugById.get(chapter.book_id);
      if (slug) urls.push({ loc: siteUrl + '/books/' + encodeURIComponent(String(slug)) + '/chapter-' + chapter.chapter_number, lastmod: validDate(chapter.created_at) });
    }
    for (const article of articles || []) urls.push({ loc: siteUrl + '/blog/' + encodeURIComponent(article.slug), lastmod: validDate(article.updated_at || article.published_at) });
    for (const job of jobs || []) urls.push({ loc: siteUrl + '/jobs/' + encodeURIComponent(job.slug), lastmod: validDate(job.updated_at || job.published_at) });
    for (const opportunity of opportunities || []) urls.push({ loc: siteUrl + '/opportunities/' + encodeURIComponent(opportunity.slug), lastmod: validDate(opportunity.updated_at) });
    const body = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      urls.map(url => '<url><loc>' + xmlEscape(url.loc) + '</loc>' + (url.lastmod ? '<lastmod>' + url.lastmod + '</lastmod>' : '') + '</url>').join('') +
      '</urlset>';
    res.status(200).setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=900');
    return res.send(body);
  } catch (error) {
    console.error('Openleaf sitemap generation failed:', error);
    res.status(500).setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.send('Unable to generate sitemap');
  }
}