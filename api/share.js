export default async function handler(req, res) {
  const origin = `https://${req.headers.host || 'www.openleaf.com.ng'}`
  const type = String(req.query.type || '')
  const slug = String(req.query.slug || '')

  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char])

  const plainText = (value) => {
    if (Array.isArray(value)) return value.map(plainText).join(' ')
    if (value && typeof value === 'object') return Object.values(value).map(plainText).join(' ')
    return String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  }

  const fallback = async () => {
    const response = await fetch(new URL('/index.html', origin))
    const html = await response.text()
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300')
    res.status(response.status).send(html)
  }

  if (!['book', 'article', 'job', 'opportunity'].includes(type) || !slug) return fallback()

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  if (!supabaseUrl || !anonKey) return fallback()

  try {
    const table = type === 'book' ? 'books' : type === 'job' ? 'jobs' : type === 'opportunity' ? 'opportunities' : 'articles'
    const endpoint = new URL(`/rest/v1/${table}`, supabaseUrl)
    endpoint.searchParams.set('select', '*')
    endpoint.searchParams.set('slug', `eq.${slug}`)
    endpoint.searchParams.set('is_published', 'eq.true')
    endpoint.searchParams.set('limit', '1')

    const response = await fetch(endpoint, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` }
    })
    if (!response.ok) return fallback()
    const rows = await response.json()
    const item = rows[0]
    if (!item) return fallback()

    const title = String(item.title || (type === 'book' ? 'Book' : type === 'job' ? 'Job opportunity' : type === 'opportunity' ? 'Scholarship or grant' : 'Article'))
    const subtitle = type === 'book' ? plainText(item.subtitle) : type === 'job' ? plainText(item.company_name) : type === 'opportunity' ? plainText(item.provider) : ''
    const description = plainText(item.excerpt || item.description || item.subtitle || item.body).slice(0, 280)
      || `Read ${title} on Naija Openleaf.`
    const imageValue = item.cover_url || item.image_url || item.featured_image_url || item.cover_image_url || ''
    const image = /^https?:\/\//i.test(imageValue) ? imageValue : ''
    const pagePath = type === 'book' ? `/books/${encodeURIComponent(slug)}` : type === 'job' ? `/jobs/${encodeURIComponent(slug)}` : type === 'opportunity' ? `/opportunities/${encodeURIComponent(slug)}` : `/blog/${encodeURIComponent(slug)}`
    const pageUrl = new URL(pagePath, origin).toString()
    const fullTitle = subtitle ? `${title} — ${subtitle} | Naija Openleaf` : `${title} | Openleaf`

    const indexResponse = await fetch(new URL('/index.html', origin))
    let html = await indexResponse.text()
    const meta = [
      ['property', 'og:type', type === 'book' ? 'book' : 'article'],
      ['property', 'og:site_name', 'Naija Openleaf'],
      ['property', 'og:title', fullTitle],
      ['property', 'og:description', description],
      ['property', 'og:url', pageUrl],
      ['name', 'twitter:card', image ? 'summary_large_image' : 'summary'],
      ['name', 'twitter:title', fullTitle],
      ['name', 'twitter:description', description]
    ]
    if (image) {
      meta.push(['property', 'og:image', image], ['name', 'twitter:image', image])
    }
    const tags = meta.map(([attribute, name, value]) => `<meta ${attribute}="${name}" content="${escapeHtml(value)}" />`).join('\n    ')
    html = html
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(fullTitle)}</title>`)
      .replace(/<meta name="description" content="[^"]*"\s*\/>/i, `<meta name="description" content="${escapeHtml(description)}" />`)
      .replace('</head>', `<link rel="canonical" href="${escapeHtml(pageUrl)}" />\n    ${tags}\n  </head>`)

    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300')
    res.status(200).send(html)
  } catch (error) {
    console.error('Naija Openleaf share metadata error:', error)
    return fallback()
  }
}
