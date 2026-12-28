import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BriefcaseBusiness, CalendarDays, CheckCircle2, Clock3, MapPin } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Job = {
  id:string; title:string; slug:string; company_name:string; category:string; employment_type:string;
  work_mode:string; location:string; salary:string|null; description:string; requirements:string;
  application_url:string|null; application_email:string|null; source_url:string|null; deadline:string|null;
  is_featured:boolean; is_verified:boolean; published_at:string|null
}
const today = () => { const d=new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-') }
const expired = (job:Job) => Boolean(job.deadline && job.deadline < today())
const lines = (value:string) => value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)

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

function JobCard({job}:{job:Job}) {
  return <article className="job-card">
    <div className="job-card-top"><span className="job-category">{job.category}</span>{job.is_featured&&<span className="job-featured">Featured</span>}</div>
    <h2><Link to={'/jobs/'+job.slug}>{job.title}</Link></h2>
    <div className="job-company">{job.company_name}{job.is_verified&&<span title="Naija Openleaf checked the source of this listing"><CheckCircle2 size={14}/> Source checked</span>}</div>
    <div className="job-meta"><span><MapPin size={14}/>{job.location}</span><span><BriefcaseBusiness size={14}/>{job.employment_type}</span><span>{job.work_mode}</span></div>
    {job.salary&&<p className="job-salary">{job.salary}</p>}
    <p className="job-card-description">{job.description}</p>
    {job.requirements&&<div className="job-card-requirements"><strong>What they're looking for</strong><p>{lines(job.requirements).slice(0,2).join(' · ')}</p></div>}
    <div className="job-card-bottom"><small>{job.deadline?'Apply by '+new Date(job.deadline+'T00:00:00').toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric'}):'Deadline not specified'}</small><div className="job-card-actions"><ShareLinkButton title={job.title} path={'/jobs/'+job.slug}/><Link to={'/jobs/'+job.slug}>View opportunity <ArrowRight size={15}/></Link></div></div>
  </article>
}

export function JobsPage() {
  const [jobs,setJobs]=useState<Job[]>([])
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [filter,setFilter]=useState('All')
  useEffect(()=>{let active=true;async function load(){if(!supabase){setError('The jobs connection is not configured.');setLoading(false);return}const {data,error}=await supabase.from('jobs').select('*').eq('is_published',true).order('is_featured',{ascending:false}).order('published_at',{ascending:false});if(!active)return;if(error)setError('We could not load opportunities right now. Please try again soon.');else setJobs((data||[]).filter((job:Job)=>!expired(job)));setLoading(false)}void load();return()=>{active=false}},[])
  const categories=useMemo(()=>['All',...Array.from(new Set(jobs.map(j=>j.category))).sort()], [jobs])
  const visible=filter==='All'?jobs:jobs.filter(j=>j.category===filter)
  return <><section className="page-intro container"><span className="eyebrow">NAIJA OPENLEAF · CAREER DESK</span><h1>Find your next opportunity.</h1><p>Explore job vacancies, internships, graduate programmes and remote opportunities. Always check the employer's details before applying.</p></section>
    <section className="container jobs-section"><div className="jobs-toolbar"><div><strong>{jobs.length}</strong> current opportunities</div><div className="jobs-filters" aria-label="Filter opportunities">{categories.map(c=><button key={c} className={filter===c?'active':''} onClick={()=>setFilter(c)}>{c}</button>)}</div></div>
    {loading?<p className="empty-state">Loading opportunities…</p>:error?<p className="empty-state">{error}</p>:visible.length?<div className="jobs-grid">{visible.map(job=><JobCard key={job.id} job={job}/>)}</div>:<div className="jobs-empty"><BriefcaseBusiness size={28}/><h2>No current listings yet</h2><p>New opportunities will appear here as they are published. Check back soon.</p></div>}
    <div className="jobs-safety-note"><strong>Stay safe while applying.</strong> Naija Openleaf does not charge applicants. Never pay a recruiter to secure a job, and verify the employer and application link before sharing personal information.</div>
    </section></>
}

export function JobDetailPage() {
  const {slug=''}=useParams()
  const [job,setJob]=useState<Job|null>(null)
  const [loading,setLoading]=useState(true)
  useEffect(()=>{let active=true;async function load(){if(!supabase){setLoading(false);return}const {data}=await supabase.from('jobs').select('*').eq('slug',slug).eq('is_published',true).maybeSingle();if(active){setJob(data as Job|null);setLoading(false)}}void load();return()=>{active=false}},[slug])
  if(loading)return <section className="page-intro container"><p>Loading opportunity…</p></section>
  if(!job)return <section className="info-page container"><span className="eyebrow">OPPORTUNITY NOT FOUND</span><h1>This listing is unavailable.</h1><p>It may have expired or been removed.</p><Link className="button button-primary" to="/jobs">Browse current opportunities <ArrowRight size={16}/></Link></section>
  const isExpired=expired(job)
  const apply=job.application_url || (job.application_email?'mailto:'+job.application_email:'')
  return <article className="job-detail container"><div className="detail-top-actions"><Link to="/jobs" className="back-link"><ArrowLeft size={16}/> All opportunities</Link><ShareLinkButton title={job.title} path={'/jobs/'+job.slug}/></div>
    <span className="eyebrow">{job.category} · {job.employment_type}</span><h1>{job.title}</h1>
    <div className="job-detail-company">{job.company_name}{job.is_verified&&<span><CheckCircle2 size={15}/> Source checked by Naija Openleaf</span>}</div>
    <div className="job-detail-meta"><span><MapPin size={16}/>{job.location}</span><span><BriefcaseBusiness size={16}/>{job.work_mode}</span><span><Clock3 size={16}/>{job.employment_type}</span></div>
    {job.salary&&<p className="job-detail-salary">{job.salary}</p>}
    {isExpired&&<p className="job-expired">This opportunity's application deadline has passed.</p>}
    <div className="job-detail-layout"><div className="job-detail-body"><section><h2>About this opportunity</h2><p>{job.description}</p></section>{job.requirements&&<section><h2>Who should apply</h2><ul>{lines(job.requirements).map((item,i)=><li key={i}>{item}</li>)}</ul></section>}
      <section className="job-detail-facts"><h2>Job details</h2><dl><div><dt>Employer</dt><dd>{job.company_name}</dd></div><div><dt>Category</dt><dd>{job.category}</dd></div><div><dt>Employment</dt><dd>{job.employment_type}</dd></div><div><dt>Work arrangement</dt><dd>{job.work_mode}</dd></div><div><dt>Location</dt><dd>{job.location}</dd></div>{job.salary&&<div><dt>Compensation</dt><dd>{job.salary}</dd></div>}{job.deadline&&<div><dt>Application deadline</dt><dd>{new Date(job.deadline+'T00:00:00').toLocaleDateString('en-NG',{day:'numeric',month:'long',year:'numeric'})}</dd></div>}</dl></section>
      {job.source_url&&<p className="job-source">Listing source: <a href={job.source_url} target="_blank" rel="noopener noreferrer">View original announcement ↗</a></p>}
      <p className="job-disclaimer">Naija Openleaf shares opportunities for informational purposes. We are not the employer or recruiter. Confirm all details with the organisation before applying. Never pay an application or recruitment fee.</p>
    </div><aside className="job-apply-panel"><div className="job-ad-notice"><span>ADVERTISEMENT</span><p>Naija Openleaf is supported by advertising. Thank you for keeping free opportunities available.</p></div><span className="eyebrow">APPLICATION</span><h2>{isExpired?'Applications may be closed':'Ready to apply?'}</h2>{job.deadline&&<p><CalendarDays size={15}/> Deadline: {new Date(job.deadline+'T00:00:00').toLocaleDateString('en-NG',{day:'numeric',month:'long',year:'numeric'})}</p>}{apply&&!isExpired?<a className="button button-primary" href={apply} target={job.application_url?'_blank':undefined} rel={job.application_url?'noopener noreferrer':undefined}>Apply now <ArrowRight size={16}/></a>:<span className="job-no-apply">Application details unavailable</span>}</aside></div>
  </article>
}
