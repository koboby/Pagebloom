import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CalendarDays, GraduationCap, ExternalLink } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Opportunity = {
  id:string; title:string; slug:string; opportunity_type:string; provider:string; country:string|null;
  location:string|null; study_level:string|null; funding_amount:string|null; description:string;
  eligibility:string|null; requirements:string|null; benefits:string|null; application_url:string;
  source_url:string; opens_at:string|null; deadline:string|null; status:'open'|'upcoming'|'closed';
  is_verified:boolean
}
const today = () => { const d=new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-') }
const dateLabel = (value:string|null) => value ? new Date(value+'T00:00:00').toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric'}) : 'To be announced'
const upcoming = (item:Opportunity) => item.status==='upcoming' && (!item.opens_at || item.opens_at>today())
const active = (item:Opportunity) => item.status!=='closed' && (!item.deadline || item.deadline >= today())

function ShareLinkButton({title, path}:{title:string;path:string}) {
  const [copied,setCopied]=useState(false)
  async function share() {
    const url=window.location.origin+path
    if(navigator.share) {
      try { await navigator.share({title,url}); return } catch(error) {
        if(error instanceof Error && error.name==='AbortError') return
      }
    }
    try { await navigator.clipboard.writeText(url); setCopied(true); window.setTimeout(()=>setCopied(false),2200) }
    catch { const field=document.createElement('textarea'); field.value=url; field.style.position='fixed'; field.style.opacity='0'; document.body.appendChild(field); field.select(); const success=document.execCommand('copy'); document.body.removeChild(field); if(success){setCopied(true);window.setTimeout(()=>setCopied(false),2200)} }
  }
  return <button type="button" className="share-link-button" onClick={share} aria-label={copied?'Link copied':'Share or copy link'}>{copied?'Link copied':'Share / Copy link'}</button>
}

function OpportunityCard({item}:{item:Opportunity}) {
  return <article className="opportunity-card">
    <div className="opportunity-card-top"><span>{item.opportunity_type}</span><span className={upcoming(item)?'upcoming':'open'}>{upcoming(item)?'Opens soon':'Applications open'}</span></div>
    <h2><Link to={'/opportunities/'+item.slug}>{item.title}</Link></h2>
    <p className="opportunity-provider">{item.provider}</p>
    <p className="opportunity-description">{item.description}</p>
    <div className="opportunity-facts">
      {item.funding_amount&&<span><strong>Value</strong>{item.funding_amount}</span>}
      {item.study_level&&<span><strong>Level</strong>{item.study_level}</span>}
      {item.country&&<span><strong>Eligibility</strong>{item.country}</span>}
    </div>
    <div className="opportunity-card-bottom"><small>{upcoming(item)?'Opens '+dateLabel(item.opens_at):'Deadline '+dateLabel(item.deadline)}</small><div className="opportunity-card-actions"><ShareLinkButton title={item.title} path={'/opportunities/'+item.slug}/><Link to={'/opportunities/'+item.slug}>Full details <ArrowRight size={15}/></Link></div></div>
  </article>
}

export function OpportunitiesPage() {
  const [items,setItems]=useState<Opportunity[]>([])
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [filter,setFilter]=useState('All')
  useEffect(()=>{let live=true;async function load(){
    if(!supabase){setError('The opportunities connection is not configured.');setLoading(false);return}
    const {data,error}=await supabase.from('opportunities').select('*').eq('is_published',true).in('status',['open','upcoming']).order('deadline',{ascending:true,nullsFirst:false})
    if(!live)return
    if(error)setError('We could not load scholarships and grants right now.')
    else setItems((data||[]).filter((x:Opportunity)=>active(x)))
    setLoading(false)
  }void load();return()=>{live=false}},[])
  const visible=useMemo(()=>filter==='All'?items:items.filter(x=>x.opportunity_type===filter),[items,filter])
  return <>
    <section className="page-intro container"><span className="eyebrow">NAIJA OPENLEAF · OPPORTUNITY DESK</span><h1>Find funding for your next step.</h1><p>Scholarships, grants and fellowships with application information, eligibility notes and links to the provider’s official application page.</p></section>
    <section className="container opportunities-section">
      <div className="opportunities-toolbar"><div><strong>{items.length}</strong> current and upcoming opportunities</div><div className="opportunity-filters">{['All','scholarship','grant','fellowship','funding'].map(x=><button key={x} className={filter===x?'active':''} onClick={()=>setFilter(x)}>{x==='All'?'All':x[0].toUpperCase()+x.slice(1)}</button>)}</div></div>
      {loading?<p className="empty-state">Loading opportunities…</p>:error?<p className="empty-state">{error}</p>:visible.length?<div className="opportunities-grid">{visible.map(x=><OpportunityCard key={x.id} item={x}/>)}</div>:<div className="jobs-empty"><GraduationCap size={28}/><h2>No matching opportunities</h2><p>Check back as new application rounds are confirmed.</p></div>}
      <p className="opportunity-safety"><strong>Before you apply:</strong> Deadlines and eligibility can change. Always read the provider’s official notice. Naija Openleaf does not charge applicants and cannot guarantee selection or funding.</p>
    </section>
  </>
}

export function OpportunityDetailPage() {
  const {slug=''}=useParams()
  const [item,setItem]=useState<Opportunity|null>(null)
  const [loading,setLoading]=useState(true)
  useEffect(()=>{let live=true;async function load(){
    if(!supabase){setLoading(false);return}
    const {data}=await supabase.from('opportunities').select('*').eq('slug',slug).eq('is_published',true).maybeSingle()
    if(live){setItem(data as Opportunity|null);setLoading(false)}
  }void load();return()=>{live=false}},[slug])
  if(loading)return <section className="page-intro container"><p>Loading opportunity…</p></section>
  if(!item || !active(item))return <section className="info-page container"><span className="eyebrow">OPPORTUNITY UNAVAILABLE</span><h1>This opportunity is no longer available.</h1><p>It may have closed or been removed after review.</p><Link className="button button-primary" to="/opportunities">Browse opportunities <ArrowRight size={16}/></Link></section>
  const ready=!upcoming(item)
  return <article className="opportunity-detail container">
    <div className="detail-top-actions"><Link to="/opportunities" className="back-link"><ArrowLeft size={16}/> All scholarships & grants</Link><ShareLinkButton title={item.title} path={'/opportunities/'+item.slug}/></div>
    <span className="eyebrow">{item.opportunity_type} · {upcoming(item)?'Opening soon':'Applications open'}</span>
    <h1>{item.title}</h1><p className="opportunity-provider">{item.provider}</p>
    <div className="opportunity-detail-meta">
      {item.funding_amount&&<span><strong>Funding / award</strong>{item.funding_amount}</span>}
      {item.study_level&&<span><strong>Study / applicant level</strong>{item.study_level}</span>}
      {item.country&&<span><strong>Eligible applicants</strong>{item.country}</span>}
      {item.location&&<span><strong>Location</strong>{item.location}</span>}
      <span><strong>Application opens</strong>{dateLabel(item.opens_at)}</span>
      <span><strong>Deadline</strong>{dateLabel(item.deadline)}</span>
    </div>
    <div className="opportunity-detail-layout">
      <div className="opportunity-detail-body">
        <section><h2>About this opportunity</h2><p>{item.description}</p></section>
        {item.eligibility&&<section><h2>Who can apply</h2><p>{item.eligibility}</p></section>}
        {item.requirements&&<section><h2>How to apply / requirements</h2><p>{item.requirements}</p></section>}
        {item.benefits&&<section><h2>What the award provides</h2><p>{item.benefits}</p></section>}
        <p className="opportunity-source">Official information: <a href={item.source_url} target="_blank" rel="noopener noreferrer">Read provider notice <ExternalLink size={14}/></a></p>
      </div>
      <aside className="opportunity-apply-panel">
        <div className="job-ad-notice"><span>ADVERTISEMENT</span><p>This page supports free access to opportunities through advertising.</p></div>
        <span className="eyebrow">APPLICATION</span>
        <h2>{ready?'Apply through the provider':'Applications open soon'}</h2>
        <p><CalendarDays size={15}/> {upcoming(item)?'Opens '+dateLabel(item.opens_at):'Deadline '+dateLabel(item.deadline)}</p>
        {ready?<a className="button button-primary" href={item.application_url} target="_blank" rel="noopener noreferrer">Continue to official application <ArrowRight size={16}/></a>:<span className="job-no-apply">The application link will be available when the window opens.</span>}
        <p className="opportunity-disclaimer">Naija Openleaf is an independent information platform, not the awarding organisation. Confirm all conditions on the provider’s website before submitting personal documents or paying any fee.</p>
      </aside>
    </div>
  </article>
}
