export default async function handler(req, res) {
  const siteUrl = 'https://www.openleaf.com.ng'
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY

  const xmlEscape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
  })[char])

  const urlEntry = (path, lastmod) => `<url><loc>${xmlEscape(siteUrl + path)}</loc>${lastmod ? `<lastmod>${xmlEscape(new Date(lastmod).toISOString())}</lastmod>` : ''}</url>`

  const entries = [
    urlEntry('/'),
    urlEntry('/books'),
    urlEntry('/blog'),
    urlEntry('/topics')
  ]

  if (supabaseUrl && anonKey) {
    try {
      const fetchPublished = async (table, select) => {
        const endpoint = new URL(`/rest/v1/${table}`, supabaseUrl)
        endpoint.searchParams.set('select', select)
        endpoint.searchParams.set('is_published', 'eq.true')
        const response = await fetch(endpoint, {
          headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` }
        })
        if (!response.ok) throw new Error(`Could not read published ${table}: ${response.status}`)
        return response.json()
      }

      const [books, articles] = await Promise.all([
        fetchPublished('books', 'id,slug,updated_at,published_at'),
        fetchPublished('articles', 'slug,updated_at,published_at')
      ])

      for (const book of books) {
        if (book.slug) entries.push(urlEntry(`/books/${encodeURIComponent(book.slug)}`, book.updated_at || book.published_at))
      }
      for (const article of articles) {
        if (article.slug) entries.push(urlEntry(`/blog/${encodeURIComponent(article.slug)}`, article.updated_at || article.published_at))
      }

      // Include only published chapters belonging to published books.
      if (books.length) {
        const bookIds = books.map(book => book.id).filter(Boolean)
        if (bookIds.length) {
          const endpoint = new URL('/rest/v1/chapters', supabaseUrl)
          endpoint.searchParams.set('select', 'book_id,chapter_number,updated_at,published_at')
          endpoint.searchParams.set('is_published', 'eq.true')
          endpoint.searchParams.set('book_id', `in.(${bookIds.join(',')})`)
          const response = await fetch(endpoint, {
            headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` }
          })
          if (response.ok) {
            const chapters = await response.json()
            const bookById = new Map(books.map(book => [book.id, book]))
            for (const chapter of chapters) {
              const book = bookById.get(chapter.book_id)
              if (book?.slug && Number(chapter.chapter_number) > 0) {
                entries.push(urlEntry(`/books/${encodeURIComponent(book.slug)}/chapter-${Number(chapter.chapter_number)}`, chapter.updated_at || chapter.published_at))
              }
            }
          }
        }
      }
    } catch (error) {
      console.error('Openleaf sitemap generation failed:', error)
      res.setHeader('Cache-Control', 'no-store')
      res.status(503).setHeader('Content-Type', 'text/plain; charset=utf-8')
      return res.send('Sitemap is temporarily unavailable. Please try again shortly.')
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>`
  res.setHeader('Content-Type', 'application/xml; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=900')
  res.status(200).send(xml)
}
