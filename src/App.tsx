import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Route, Routes, useNavigate, useParams, useSearchParams, useLocation } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BookOpen, Bookmark, Check, ChevronDown, Clock3, Command, Copy, Coffee, Leaf, List, Menu, Moon, Search, Share2, Sun, X } from 'lucide-react'
import { articles, books, topics } from './content'
import AdminApp from './admin/Admin'
import { JobsPage, JobDetailPage } from './jobs/Jobs'
import { OpportunitiesPage, OpportunityDetailPage } from './jobs/Opportunities'
import { supabase } from './lib/supabase'

type SiteContent = { books: typeof books; articles: typeof articles; topics: string[]; error: string }
const SiteContentContext = createContext<SiteContent>({ books, articles, topics, error: '' })
function useSiteContent() { return useContext(SiteContentContext) }

function App() {
  const location = useLocation()
  const [content,setContent] = useState<SiteContent>({books,articles,topics,error:''})
  useEffect(() => {
    let active = true
    async function load() {
      if (!supabase) {
        if (active) setContent(prev => ({...prev,error:'The public content connection is not configured.'}))
        return
      }
      try {
        // Query each table directly. Avoid nested PostgREST relationship selects,
        // which can fail as a whole if relationship metadata is unavailable.
        const [bookResult,articleResult,topicResult,chapterResult] = await Promise.all([
          supabase.from('books').select('*').eq('is_published',true),
          supabase.from('articles').select('*').eq('is_published',true).order('published_at',{ascending:false}),
          supabase.from('topics').select('*'),
          supabase.from('chapters').select('*').eq('is_published',true).order('chapter_number')
        ])
        if (!active) return
        const failed = [bookResult,articleResult,topicResult,chapterResult].find(result => result.error)
        if (failed?.error) {
          console.error('Naija Openleaf public content load failed:',failed.error)
          setContent(prev => ({...prev,error:'We could not load the library right now. Please refresh in a moment.'}))
          return
        }
        const topicNames = new Map((topicResult.data||[]).map((topic:any) => [topic.id,topic.name]))
        const grouped = new Map<string,any[]>()
        ;(chapterResult.data||[]).forEach((chapter:any) => {
          const rows = grouped.get(chapter.book_id)||[]
          rows.push(chapter)
          grouped.set(chapter.book_id,rows)
        })
        const mappedBooks = (bookResult.data||[]).map((book:any) => {
          const chapters = grouped.get(book.id)||[]
          return {
            slug:book.slug,title:book.title,subtitle:book.subtitle||'',
            topic:topicNames.get(book.topic_id)||'Reading',description:book.description||'',
            minutes:chapters.reduce((total:number,chapter:any)=>total+(chapter.reading_minutes||0),0),
            cover:book.cover_url||'',accent:'#d9bba0',
            chapters:chapters.map((chapter:any)=>({title:chapter.title,minutes:chapter.reading_minutes||1,body:Array.isArray(chapter.body)?chapter.body:[]}))
          }
        })
        const mappedArticles = (articleResult.data||[]).map((article:any)=>({
          slug:article.slug,title:article.title,category:topicNames.get(article.topic_id)||'Journal',
          date:article.published_at?new Date(article.published_at).toLocaleDateString('en',{month:'long',day:'numeric',year:'numeric'}):'',
          minutes:article.reading_minutes||1,excerpt:article.excerpt||'',
          body:Array.isArray(article.body)?article.body:[]
        }))
        setContent({books:mappedBooks as any,articles:mappedArticles as any,topics:(topicResult.data||[]).map((topic:any)=>topic.name),error:''})
      } catch (error) {
        console.error('Naija Openleaf public content load failed:',error)
        if (active) setContent(prev=>({...prev,error:'We could not load the library right now. Please refresh in a moment.'}))
      }
    }
    load()
    return () => { active=false }
  },[]);
  useEffect(() => {
    if (location.pathname.startsWith('/admin') || !supabase) return
    let active = true
    async function trackPublicVisit() {
      try {
        // Exclude the signed-in site owner even when viewing public reading pages.
        const { data: { session } } = await supabase!.auth.getSession()
        if (!active || session?.user.email?.toLowerCase() === 'ummuunaysah2006@gmail.com') return
        let visitorId = localStorage.getItem('openleaf-visitor-id')
        if (!visitorId) {
          visitorId = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : 'v-' + Math.random().toString(36).slice(2) + Date.now().toString(36)
          localStorage.setItem('openleaf-visitor-id', visitorId)
        }
        const { error } = await supabase!.from('visitor_events').insert({ visitor_id: visitorId, page_path: location.pathname + location.search, referrer: document.referrer || null })
        if (error) console.warn('Naija Openleaf visit tracking unavailable:', error.message)
      } catch (error) { console.warn('Naija Openleaf visit tracking unavailable:', error) }
    }
    void trackPublicVisit()
    return () => { active = false }
  }, [location.pathname, location.search])
  const [dark,setDark] = useState(() => localStorage.getItem('openleaf-theme') === 'dark')
  const [searchOpen,setSearchOpen] = useState(false)
  const [query,setQuery] = useState('')
  const [mobileOpen,setMobileOpen] = useState(false)
  useEffect(()=>{ document.documentElement.dataset.theme = dark ? 'dark' : 'light'; localStorage.setItem('openleaf-theme',dark?'dark':'light') },[dark])
  useEffect(()=>{ const key=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setSearchOpen(true)} if(e.key==='Escape')setSearchOpen(false)};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[])
  const results = useMemo(()=>{const q=query.toLowerCase().trim();if(!q)return[];return [...content.books.map(x=>({title:x.title,detail:x.topic,to:'/books/'+x.slug,type:'Book'})),...content.articles.map(x=>({title:x.title,detail:x.category,to:'/blog/'+x.slug,type:'Article'}))].filter(x=>(x.title+' '+x.detail).toLowerCase().includes(q))},[query,content])
  return <SiteContentContext.Provider value={content}><div className="site-shell">
    <header className="site-header"><div className="header-inner">
      <Link to="/" className="brand"><span className="brand-mark"><Leaf size={18}/></span><span>naija openleaf<span className="brand-dot">.</span></span></Link>
      <nav className="desktop-nav"><NavLink to="/">Home</NavLink><NavLink to="/books">Books</NavLink><NavLink to="/blog">Blog</NavLink><NavLink to="/jobs">Jobs</NavLink><NavLink to="/opportunities">Scholarships & Grants</NavLink><NavLink to="/topics">Topics</NavLink></nav>
      <div className="header-actions"><button className="icon-button search-trigger" aria-label="Search" onClick={()=>setSearchOpen(true)}><Search size={18}/><span>Search</span><kbd>⌘ K</kbd></button><button className="icon-button theme-button" aria-label="Toggle color theme" onClick={()=>setDark(!dark)}>{dark?<Sun size={18}/>:<Moon size={18}/>}</button><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={()=>setMobileOpen(!mobileOpen)}>{mobileOpen?<X/>:<Menu/>}</button></div>
    </div>{mobileOpen&&<nav className="mobile-nav"><NavLink onClick={()=>setMobileOpen(false)} to="/">Home</NavLink><NavLink onClick={()=>setMobileOpen(false)} to="/books">Books</NavLink><NavLink onClick={()=>setMobileOpen(false)} to="/blog">Blog</NavLink><NavLink onClick={()=>setMobileOpen(false)} to="/jobs">Jobs</NavLink><NavLink onClick={()=>setMobileOpen(false)} to="/opportunities">Scholarships & Grants</NavLink><NavLink onClick={()=>setMobileOpen(false)} to="/topics">Topics</NavLink></nav>}</header>
    {searchOpen&&<div className="search-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setSearchOpen(false)}}><section className="search-modal"><div className="search-field"><Search size={20}/><input autoFocus placeholder="Search books, ideas and guides..." value={query} onChange={e=>setQuery(e.target.value)}/><button className="icon-button" aria-label="Close search" onClick={()=>setSearchOpen(false)}><X size={18}/></button></div><div className="search-results">{query?results.length?results.map(r=><Link key={r.to} to={r.to} onClick={()=>setSearchOpen(false)} className="search-result"><span className="result-icon"><BookOpen size={17}/></span><span><strong>{r.title}</strong><small>{r.type} · {r.detail}</small></span><ArrowRight size={16}/></Link>):<p className="empty-state">No results yet. Try another search.</p>:<div className="search-hint"><Command size={15}/> Start typing to explore Naija Openleaf</div>}</div></section></div>}
    <main><Routes><Route path="/admin" element={<AdminApp/>}/><Route path="/admin/*" element={<AdminApp/>}/><Route path="/" element={<Home/>}/><Route path="/books" element={<BooksPage/>}/><Route path="/books/:slug" element={<BookPage/>}/><Route path="/books/:slug/*" element={<Reader/>}/><Route path="/blog" element={<BlogPage/>}/><Route path="/blog/:slug" element={<ArticlePage/>}/><Route path="/jobs" element={<JobsPage/>}/><Route path="/jobs/:slug" element={<JobDetailPage/>}/><Route path="/opportunities" element={<OpportunitiesPage/>}/><Route path="/opportunities/:slug" element={<OpportunityDetailPage/>}/><Route path="/topics" element={<TopicsPage/>}/><Route path="/about" element={<InfoPage title="A little about Naija Openleaf" text="Naija Openleaf is a quiet corner of the internet for stories, thoughtful ideas and useful knowledge. Created by Fateemah, it is a free reading space where every book and article lives right here on the web."/>}/><Route path="/contact" element={<InfoPage title="We would love to hear from you" text="Have a question, correction or reading suggestion? Send a note to hello@openleaf.com. We aim to make this space useful, welcoming and easy to read."/>}/><Route path="/privacy" element={<InfoPage title="Privacy policy" text="Naija Openleaf respects your privacy. This sample policy should be reviewed and completed with the site's final analytics, advertising, cookie and contact-form providers before launch. If advertising is enabled, third-party vendors may use cookies or similar technologies to serve and measure ads, subject to your consent where required."/>}/><Route path="/terms" element={<InfoPage title="Terms of use" text="Naija Openleaf content is provided for personal, informational reading. You may read and share links to pages, but you may not republish, sell or distribute our writing without permission. Content is not professional, medical, legal or financial advice."/>}/><Route path="*" element={<NotFound/>}/></Routes></main>
    <Footer/>
  </div></SiteContentContext.Provider>
}


function safeRichHtml(value:string) {
  if (!value || !/[<>]/.test(value)) return '';
  const doc = new DOMParser().parseFromString(value,'text/html');
  const allowed = new Set(['P','H1','H2','H3','H4','H5','H6','PRE','CODE','HR','BLOCKQUOTE','STRONG','B','EM','I','U','S','STRIKE','DEL','MARK','SUP','SUB','UL','OL','LI','BR','SPAN','DIV','IMG','A','FONT']);
  doc.body.querySelectorAll('*').forEach(node=>{
    if(!allowed.has(node.tagName)){node.replaceWith(...Array.from(node.childNodes));return}
    Array.from(node.attributes).forEach(attr=>{
      const name=attr.name.toLowerCase();
      if(name==='style'){
        const el=node as HTMLElement, keep:string[]=[];
        for(const prop of ['font-size','font-family','font-weight','font-style','text-decoration','text-align','color','background-color']){
          const value=el.style.getPropertyValue(prop).trim();
          if(value&&!/url\s*\(|expression|javascript/i.test(value))keep.push(prop+':'+value);
        }
        if(keep.length)el.setAttribute('style',keep.join(';'));else el.removeAttribute('style');
        return;
      }
      const ok=(node.tagName==='IMG'&&['src','alt','title'].includes(name))||(node.tagName==='A'&&['href','title'].includes(name))||(node.tagName==='FONT'&&['size','face','color'].includes(name));
      if(!ok)node.removeAttribute(attr.name);
    });
    if(node.tagName==='IMG'){const src=(node as HTMLImageElement).getAttribute('src')||'';if(!/^https:\/\//i.test(src))node.remove();else (node as HTMLElement).setAttribute('style','max-width:100%;height:auto')}
    if(node.tagName==='A'){const href=node.getAttribute('href')||'';if(!/^(https?:\x2f\x2f|\x2f(?!\x2f)|#)/i.test(href))node.removeAttribute('href');else if(/^https?:\x2f\x2f/i.test(href)){node.setAttribute('target','_blank');node.setAttribute('rel','noopener noreferrer')}}
  });
  return doc.body.innerHTML;
}
function linkifyHtml(html:string) {
  const doc = new DOMParser().parseFromString(html,'text/html');
  const walker = doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT);
  const nodes:Text[]=[]; let current:Node|null;
  while((current=walker.nextNode())) {
    const parent=current.parentElement;
    if(parent && !parent.closest('a,code,pre,script,style')) nodes.push(current as Text);
  }
  const urlPattern=/(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+|(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}(?:\/[^\s<>"']*)?)/gi;
  nodes.forEach(node=>{
    const text=node.nodeValue||''; const fragment=doc.createDocumentFragment(); let last=0; let match:RegExpExecArray|null;
    urlPattern.lastIndex=0;
    while((match=urlPattern.exec(text))){
      let raw=match[0]; let trailing='';
      while(/[.,!?;:)]$/.test(raw)){trailing=raw.slice(-1)+trailing;raw=raw.slice(0,-1)}
      if(!raw)continue;
      fragment.append(doc.createTextNode(text.slice(last,match.index)));
      const anchor=doc.createElement('a'); anchor.href=/^https?:\/\//i.test(raw)?raw:'https://'+raw; anchor.textContent=raw; anchor.target='_blank'; anchor.rel='noopener noreferrer'; fragment.append(anchor);
      if(trailing)fragment.append(doc.createTextNode(trailing));
      last=match.index+match[0].length;
    }
    if(last){fragment.append(doc.createTextNode(text.slice(last)));node.replaceWith(fragment)}
  });
  return doc.body.innerHTML;
}
function RichContent({value}:{value:string}) {
  if (/[<>]/.test(value)) return <div className="rich-content" dangerouslySetInnerHTML={{__html:linkifyHtml(safeRichHtml(value))}}/>;
  const doc=new DOMParser().parseFromString('<p></p>','text/html'); doc.querySelector('p')!.textContent=value;
  return <div className="rich-content" dangerouslySetInnerHTML={{__html:linkifyHtml(doc.body.innerHTML)}}/>;
}
function PageShare({label='Share page'}:{label?:string}) {
  const [copied,setCopied]=useState(false);
  const copy=async()=>{const url=window.location.href;try{await navigator.clipboard.writeText(url);setCopied(true);window.setTimeout(()=>setCopied(false),2200)}catch{window.prompt('Copy this link:',url)}};
  const share=async()=>{const url=window.location.href;if(typeof navigator.share==='function'){try{await navigator.share({title:document.title,url})}catch(e){if(e instanceof Error&&e.name==='AbortError')return;await copy()}}else await copy()};
  return <div className="page-share-actions"><button type="button" className="article-share" onClick={share}><Share2 size={15}/>{label}</button><button type="button" className="article-share" onClick={copy}>{copied?<Check size={15}/>:<Copy size={15}/>} {copied?'Link copied':'Copy link'}</button></div>;
}

function SectionHeading({eyebrow,title,link,to}:{eyebrow:string,title:string,link?:string,to?:string}){return <div className="section-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div>{link&&to&&<Link className="text-link" to={to}>{link}<ArrowRight size={15}/></Link>}</div>}
function BookCard({book}:{book:typeof books[number]}){return <Link to={'/books/'+book.slug} className="book-card"><div className="cover-wrap"><img src={book.cover} alt="" loading="lazy"/><span className="cover-label">NAIJA OPENLEAF BOOK</span></div><div className="book-card-copy"><span className="category">{book.topic}</span><h3>{book.title}</h3><p>{book.subtitle}</p><span className="meta"><BookOpen size={14}/>{book.chapters.length} chapters <i/> <Clock3 size={14}/>{book.minutes} min</span></div></Link>}
function ArticleCard({article}:{article:typeof articles[number]}){const [copied,setCopied]=useState(false);const copy=async(e:any)=>{e.preventDefault();e.stopPropagation();const url=window.location.origin+'/blog/'+article.slug;try{await navigator.clipboard.writeText(url);setCopied(true);window.setTimeout(()=>setCopied(false),2200)}catch{window.prompt('Copy this article link:',url)}};return <div className="article-card-wrap"><Link to={'/blog/'+article.slug} className="article-card"><span className="category">{article.category}</span><h3>{article.title}</h3><p>{article.excerpt}</p><span className="meta">{article.date}<i/><Clock3 size={14}/>{article.minutes} min read</span><span className="article-arrow"><ArrowUpRightIcon/></span></Link><button type="button" className="article-card-copy" onClick={copy}><Copy size={14}/>{copied?'Copied!':'Copy link'}</button></div>}
function ArrowUpRightIcon(){return <ArrowRight size={17}/>}
function AdSlot({label='A little space for thoughtful reading'}:{label?:string}){return <div className="ad-slot" aria-label="Advertisement placement"><span>ADVERTISEMENT</span><small>{label}</small></div>}
function isBusinessTopic(topic:string){const value=(topic||'').toLowerCase();return value.includes('business')||value.includes('entrepreneur')}
function VeltroBizPromo(){return <aside className="veltro-promo" aria-label="Recommended business management tool"><div className="veltro-promo-brand"><img src="https://res.cloudinary.com/mmhrp33c/image/upload/v1795765615/2a0b9d10-ea30-11f1-9c24-171f5719750a.png" alt="Veltro Biz logo"/><div><strong>Veltro Biz</strong><span>Business management platform</span></div></div><div className="veltro-promo-copy"><span className="eyebrow">A HELPFUL BUSINESS TOOL</span><h3>Ready to manage your business in one place?</h3><p>Keep track of sales, inventory, expenses, customers and your business performance with Veltro Biz.</p><a href="https://veltro.com.ng" target="_blank" rel="noopener noreferrer">Explore Veltro Biz <ArrowRight size={15}/></a></div></aside>}
function Home(){const {books,articles,topics}=useSiteContent();return <><section className="hero container"><div className="hero-copy"><span className="eyebrow"><span className="eyebrow-line"/> A QUIETER CORNER OF THE INTERNET</span><h1>Stories that stay.<br/><em>Ideas that grow.</em></h1><p>Thoughtful books, gentle reminders and useful guides for the life you're building — all free to read, right here.</p><div className="hero-actions"><Link className="button button-primary" to="/books">Explore the library <ArrowRight size={17}/></Link><Link className="button button-quiet" to="/blog">Read the journal</Link></div><div className="reader-note"><span className="avatar-stack"><i>F</i><i>✳</i><i>♡</i></span><span>A little something for your next quiet moment.</span></div></div><div className="hero-art"><div className="hero-image-main"><img src="https://images.unsplash.com/photo-1507842217343-583bb7270b66?w=1100&q=85" alt="Sunlight falling across a welcoming library" /></div><div className="floating-note"><span className="note-flower">✳</span><span>Make room for<br/><strong>new chapters.</strong></span></div><div className="hero-caption">THE JOY OF GETTING LOST IN A GOOD BOOK</div></div></section>
  {books.length>0&&<section className="container featured-section"><SectionHeading eyebrow="A GOOD PLACE TO BEGIN" title="A little something to read" link="Browse all books" to="/books"/><div className="book-grid">{books.map(b=><BookCard key={b.slug} book={b}/>)}</div></section>}
  <section className="container quote-band"><span className="quote-mark">“</span><p>Somewhere between the pages, you might find a little more of yourself.</p><span className="quote-by">A NOTE FROM FATEEMAH</span></section>
  {articles.length>0&&<section className="container latest-section"><SectionHeading eyebrow="THE READING JOURNAL" title="Fresh thoughts for you" link="Visit the blog" to="/blog"/><div className="article-grid">{articles.slice(0,3).map(a=><ArticleCard key={a.slug} article={a}/>)}</div></section>}
  <section className="container topic-band"><div><span className="eyebrow">FOLLOW YOUR CURIOSITY</span><h2>What are you in the mood for?</h2><p>Find a thought, a story or a small nudge in the right direction.</p></div><div className="topic-pills">{topics.map(t=><Link key={t} to={'/topics?topic='+encodeURIComponent(t)}>{t}<ArrowUpRightIcon/></Link>)}</div></section>
  <div className="container"><AdSlot/></div></>}
function PageIntro({eyebrow,title,description}:{eyebrow:string,title:string,description:string}){return <section className="page-intro container"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></section>}
function BooksPage(){const {books,error}=useSiteContent();return <><PageIntro eyebrow="THE LIBRARY" title="Books for the in-between." description="Take your time. Find a chapter that meets you where you are, and read at your own pace."/><section className="container listing-section"><div className="listing-toolbar"><span>{books.length} published books</span><span>All books <ChevronDown size={15}/></span></div>{books.length?<div className="book-grid">{books.map(b=><BookCard key={b.slug} book={b}/>)}</div>:<p className="empty-state">{error||'No books have been published yet. Please check back soon.'}</p>}</section><div className="container"><AdSlot/></div></>}
function BookPage(){const {books}=useSiteContent();const {slug=''}=useParams();const book=books.find(b=>b.slug===slug);if(!book)return <NotFound/>;return <><section className="book-detail container"><div className="detail-cover"><img src={book.cover} alt={'Cover artwork for '+book.title}/></div><div className="detail-copy"><span className="eyebrow">{book.topic} · A BOOK BY FATEEMAH</span><h1>{book.title}</h1><p className="detail-subtitle">{book.subtitle}</p><p className="detail-description">{book.description}</p><div className="detail-stats"><span><BookOpen size={16}/>{book.chapters.length} chapters</span><span><Clock3 size={16}/>{book.minutes} min total</span></div>{book.chapters.length>0?<Link className="button button-primary" to={'/books/'+book.slug+'/chapter-1'}>Start reading chapter 1 <ArrowRight size={17}/></Link>:<p className="detail-description">The first chapter is being prepared. Please check back soon.</p>}<div className="byline">Written with care by <strong>Fateemah</strong></div><div className="book-share-row"><PageShare label="Share book"/></div>{isBusinessTopic(book.topic)&&<VeltroBizPromo/>}</div></section><section className="container toc-section"><div className="toc-heading"><div><span className="eyebrow">INSIDE THIS BOOK</span><h2>Table of contents</h2></div><span>{book.chapters.length} chapters</span></div><div className="toc-list">{book.chapters.map((c,i)=><Link to={'/books/'+book.slug+'/chapter-'+(i+1)} key={c.title} className="toc-row"><span className="toc-number">{String(i+1).padStart(2,'0')}</span><strong>{c.title}</strong><span className="toc-time">{c.minutes} min</span><ArrowRight size={16}/></Link>)}</div><AdSlot label="A gentle pause between chapters"/></section></>}
function Reader(){const {books}=useSiteContent();const {slug=''}=useParams();const chapterPath=window.location.pathname.split('/').filter(Boolean).at(-1)||'chapter-1';const chapter=chapterPath.startsWith('chapter-')?chapterPath.slice(8):'1';const navigate=useNavigate();const book=books.find(b=>b.slug===slug);const index=Math.max(0,Number(chapter)-1);const item=book?.chapters[index];const [font,setFont]=useState(19);const [drawer,setDrawer]=useState(false);const [progress,setProgress]=useState(0);useEffect(()=>{window.scrollTo(0,0);setProgress(0)},[slug,chapter]);useEffect(()=>{const onScroll=()=>{const max=document.documentElement.scrollHeight-window.innerHeight;setProgress(max>0?Math.min(100,Math.round(window.scrollY/max*100)):0)};window.addEventListener('scroll',onScroll);return()=>window.removeEventListener('scroll',onScroll)},[]);if(!book)return <NotFound/>;if(!item)return <section className="page-intro container"><span className="eyebrow">CHAPTER NOT AVAILABLE</span><h1>This chapter isn't published yet.</h1><p>The chapter may still be a draft, or it hasn't been added to this book. Return to the book page and check its published chapters.</p><Link className="button button-primary" to={'/books/'+slug}>Back to the book <ArrowRight size={17}/></Link></section>;return <div className="reader-page"><div className="reading-progress"><span style={{width:progress+'%'}}/></div><div className="reader-top container"><Link to={'/books/'+slug} className="back-link"><ArrowLeft size={16}/> Back to book</Link><button className="reader-tool" onClick={()=>setDrawer(!drawer)}><List size={17}/> Contents</button></div>{drawer&&<div className="drawer-backdrop" onClick={()=>setDrawer(false)}><aside className="chapter-drawer" onClick={e=>e.stopPropagation()}><div className="drawer-head"><div><span className="eyebrow">IN THIS BOOK</span><h3>{book.title}</h3></div><button className="icon-button" onClick={()=>setDrawer(false)} aria-label="Close contents"><X/></button></div>{book.chapters.map((c,i)=><Link onClick={()=>setDrawer(false)} className={'drawer-link '+(i===index?'active':'')} to={'/books/'+slug+'/chapter-'+(i+1)} key={c.title}><span>{String(i+1).padStart(2,'0')}</span>{c.title}<small>{c.minutes} min</small></Link>)}</aside></div>}<article className="reader-content"><div className="reader-kicker">{book.title.toUpperCase()} <span>·</span> CHAPTER {index+1}</div><h1>{item.title}</h1><div className="reader-byline">By Fateemah <i/> {item.minutes} min read</div><div className="reader-share-row"><PageShare label="Share chapter"/></div><div className="font-tools"><span>Reading size</span><button onClick={()=>setFont(Math.max(16,font-1))} aria-label="Decrease font size">A−</button><button onClick={()=>setFont(Math.min(25,font+1))} aria-label="Increase font size">A+</button></div><div className="reader-body" style={{fontSize:font+'px'}}>{item.body.map((p,i)=><RichContent key={i} value={p}/>)}</div><div className="reader-end"><span>✳</span><p>Take what you need from this chapter. The next page will be here when you're ready.</p></div></article><div className="container reader-ad"><AdSlot label="Thank you for supporting free reading"/></div><div className="reader-pagination container"><button disabled={index===0} onClick={()=>navigate('/books/'+slug+'/chapter-'+index)}><ArrowLeft size={16}/><span><small>PREVIOUS</small>{index>0?book.chapters[index-1].title:'Beginning'}</span></button><button disabled={index===book.chapters.length-1} onClick={()=>navigate('/books/'+slug+'/chapter-'+(index+2))}><span><small>NEXT CHAPTER</small>{index<book.chapters.length-1?book.chapters[index+1].title:'End of book'}</span><ArrowRight size={16}/></button></div></div>}
function BlogPage(){const {articles}=useSiteContent();return <><PageIntro eyebrow="THE JOURNAL" title="Notes for a fuller life." description="Little ideas, useful guides and honest reminders to take with you beyond the page."/><section className="container listing-section">{articles.length?<div className="article-grid blog-grid">{articles.map(a=><ArticleCard key={a.slug} article={a}/>)}</div>:<p className="empty-state">No articles have been published yet. Please check back soon.</p>}</section></>}
function ArticleShare(){const [copied,setCopied]=useState(false);const url=window.location.href;const copy=async()=>{try{await navigator.clipboard.writeText(url);setCopied(true);window.setTimeout(()=>setCopied(false),2200)}catch{window.prompt('Copy this article link:',url)}};const share=async()=>{if(typeof (navigator as any).share==='function'){try{await (navigator as any).share({title:document.title,url})}catch(e){if(e instanceof Error&&e.name==='AbortError')return;await copy()}}else await copy()};return <div className="article-share-actions"><button type="button" className="article-share" onClick={share}><Share2 size={15}/> Share article</button><button type="button" className="article-share" onClick={copy}>{copied?<Check size={15}/>:<Copy size={15}/>} {copied?'Link copied':'Copy link'}</button></div>}
function ArticlePage(){const {books,articles}=useSiteContent();const {slug=''}=useParams();const article=articles.find(a=>a.slug===slug);if(!article)return <NotFound/>;return <article className="article-page container"><div className="article-main"><Link to="/blog" className="back-link"><ArrowLeft size={16}/> All journal notes</Link><span className="eyebrow article-category">{article.category}</span><h1>{article.title}</h1><p className="article-deck">{article.excerpt}</p><div className="article-meta">By Fateemah <i/> {article.date} <i/> <Clock3 size={14}/>{article.minutes} min read</div><div className="article-share-row"><ArticleShare/><span>Every article has its own link — share this one with anyone.</span></div><AdSlot label="A small pause before the story"/><div className="article-body">{article.body.map((p,i)=><RichContent key={i} value={p}/ >)}</div><div className="article-signoff">With care, <strong>Fateemah</strong></div>{isBusinessTopic(article.category)&&<VeltroBizPromo/>}</div><aside className="related-aside"><span className="eyebrow">KEEP EXPLORING</span><h3>More to discover</h3>{books.slice(0,2).map(b=><Link to={'/books/'+b.slug} key={b.slug}>{b.title}<ArrowRight size={15}/></Link>)}</aside></article>}
function TopicsPage(){const {books,articles,topics}=useSiteContent();const [params]=useSearchParams();const selected=params.get('topic');const visibleTopics=selected?topics.filter(t=>t===selected):topics;return <><PageIntro eyebrow="EXPLORE BY TOPIC" title="Follow what feels interesting." description="A few paths through the library. Pick one and see where it takes you."/><section className="container topics-list">{visibleTopics.length?visibleTopics.map((t,i)=><div className="topic-row" key={t}><span>0{i+1}</span><div><h2>{t}</h2><p>{[books.filter(b=>b.topic===t).length,articles.filter(a=>a.category===t).length].reduce((a,b)=>a+b,0)} reads to explore</p></div><div className="topic-links">{books.filter(b=>b.topic===t).map(b=><Link to={'/books/'+b.slug} key={b.slug}>{b.title}</Link>)}{articles.filter(a=>a.category===t).map(a=><Link to={'/blog/'+a.slug} key={a.slug}>{a.title}</Link>)}</div></div>):<p className="empty-state">Topics will appear here as content is published.</p>}</section></>}
function InfoPage({title,text}:{title:string,text:string}){return <section className="info-page container"><span className="eyebrow">OPENLEAF · BY FATEEMAH</span><h1>{title}</h1><p>{text}</p><Link className="button button-primary" to="/">Back to home <ArrowRight size={16}/></Link></section>}
function NotFound(){return <section className="info-page container"><span className="eyebrow">A LITTLE DETOUR</span><h1>This page wandered off.</h1><p>Let's take you somewhere good to read.</p><Link className="button button-primary" to="/books">Explore the library <ArrowRight size={16}/></Link></section>}
function CoffeeSupport(){const [open,setOpen]=useState(false);const [copied,setCopied]=useState(false);const copy=async()=>{try{await navigator.clipboard.writeText('0432316594');setCopied(true);window.setTimeout(()=>setCopied(false),2200)}catch{window.prompt('Copy GTBank account number:','0432316594')}};return <><button type="button" className="coffee-support-trigger" onClick={()=>setOpen(true)}><Coffee size={16}/> Buy us a coffee</button>{open&&<div className="coffee-modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setOpen(false)}}><section className="coffee-modal" role="dialog" aria-modal="true" aria-labelledby="coffee-title"><button type="button" className="coffee-modal-close" aria-label="Close" onClick={()=>setOpen(false)}>×</button><span className="coffee-modal-icon">☕</span><span className="eyebrow">SUPPORT OPENLEAF</span><h2 id="coffee-title">Enjoying your reading?</h2><p>Your support helps us keep Naija Openleaf's books and articles free for everyone. If you'd like to contribute, you can make a bank transfer using the details below.</p><div className="coffee-bank-details"><span>Bank</span><strong>Guaranty Trust Bank (GTBank)</strong><span>Account name</span><strong>Fateemah</strong><span>Account number</span><div className="coffee-account-row"><strong>0432316594</strong><button type="button" onClick={copy}><Copy size={14}/>{copied?'Copied':'Copy'}</button></div></div><small className="coffee-thanks">Thank you for supporting thoughtful reading. ♡</small></section></div>}</>}
function Footer(){return <footer className="site-footer"><div className="container footer-main"><div className="footer-brand"><Link to="/" className="brand"><span className="brand-mark"><Leaf size={18}/></span><span>openleaf<span className="brand-dot">.</span></span></Link><p>A quiet corner for stories, ideas<br/>and the joy of reading.</p><span className="footer-author">A reading space by Fateemah ✳</span><CoffeeSupport/></div><div className="footer-links"><div><strong>Explore</strong><Link to="/books">Books</Link><Link to="/blog">Journal</Link><Link to="/jobs">Jobs & opportunities</Link><Link to="/topics">Topics</Link></div><div><strong>Naija Openleaf</strong><Link to="/about">About</Link><Link to="/contact">Contact</Link><Link to="/privacy">Privacy policy</Link><Link to="/terms">Terms of use</Link><Link to="/admin">Author sign in</Link></div></div></div><div className="container footer-bottom"><span>© {new Date().getFullYear()} Naija Openleaf. Made for curious minds.</span><span>Read slowly. Grow gently.</span></div></footer>}
export default App
