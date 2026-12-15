import React,{useEffect,useState} from 'react';
import {BookOpen,BriefcaseBusiness,ClipboardCheck,FileText,GitBranch,GraduationCap,MessageSquare,Target,TrendingUp} from 'lucide-react';
import {api,download} from '../api';

const roles=['Frontend developer','Backend developer','Data analyst','ML engineer'];
const fields={role:roles, hours:[5,10,15,20,30,40],duration:[30,60,90],
 category:['Quantitative','Logical','Verbal','Python','SQL','JavaScript'],difficulty:['Easy','Medium'],
 count:[1,2,3],kind:['technical','HR','project'],title:'text',company:'text',deadline:'date',
 min_cgpa:'number',max_backlogs:'number',source_url:'url',url:'url',description:'textarea'};
const configs={
 'Career roadmap':{endpoint:'/career-plans',fields:['role','hours','duration']},
 'Skill tests':{endpoint:'/assessments/start',fields:['category','difficulty','count']},
 'Mock interviews':{endpoint:'/interviews',fields:['role','kind','difficulty','count']},
 'Resume analyzer':{endpoint:'/resumes/analyze',fields:['role','description','file','consent']},
 'Portfolio analyzer':{endpoint:'/portfolio/analyze',fields:['url']},
 'Placement drives':{endpoint:'/drives',fields:[]},
 'Companies & drives':{endpoint:'/drives',fields:['title','company','role','deadline','min_cgpa','max_backlogs','source_url']},
 'My applications':{endpoint:'/applications',fields:[]},
 'Applications & outcomes':{endpoint:'/applications',fields:[]},
 'Progress':{endpoint:'/progress',fields:[]},
 'Training & skill gaps':{endpoint:'/admin/analytics',fields:[]},
 'Notifications':{endpoint:'/notifications',fields:[]},
 'Question bank':{endpoint:'/admin/questions',fields:[]},
 'Learning resources':{endpoint:'/resources',fields:[]},
 'Model versions':{endpoint:'/admin/model-versions',fields:[]},
};
const label=k=>k.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
const guides={
 'Resume analyzer':[FileText,'Review your resume against a role or a job description. See matching skills and evidence from your PDF.'],
 'Skill tests':[ClipboardCheck,'Practice with timed questions and review your answers after submission.'],
 'Career roadmap':[BookOpen,'Choose a target role and build a weekly learning plan.'],
 'Mock interviews':[MessageSquare,'Practice interview answers and review your feedback.'],
 'Portfolio analyzer':[GitBranch,'Review a public GitHub repository and identify improvements.'],
 'Placement drives':[BriefcaseBusiness,'Explore published opportunities and review eligibility.'],
 'Progress':[TrendingUp,'Review your saved assessments and learning activity.'],
 'Notifications':[Target,'Review training assignments and updates.']
};
function Field({name,value,change}){
 if(name==='consent')return <label><input type="checkbox" required checked={!!value} onChange={e=>change(e.target.checked)}/> I consent to processing this PDF without retaining the raw file.</label>;
 if(Array.isArray(fields[name]))return <label>{label(name)}<select value={value??fields[name][0]} onChange={e=>change(e.target.value)}>{fields[name].map(x=><option key={x}>{x}</option>)}</select></label>;
 if(fields[name]==='textarea')return <label>{label(name)} (optional)<textarea value={value||''} onChange={e=>change(e.target.value)} maxLength={10000}/></label>;
 return <label>{label(name)}<input required={name!=='source_url'} type={name==='file'?'file':fields[name]||'text'} accept={name==='file'?'.pdf':undefined} min={name==='min_cgpa'||name==='max_backlogs'?0:undefined} max={name==='min_cgpa'?10:undefined} step={name==='min_cgpa'?'0.01':undefined} value={name==='file'?undefined:value||''} onChange={e=>change(name==='file'?e.target.files[0]:e.target.value)}/></label>;
}
export function Simulator(){
 const [baseline,setBaseline]=useState(null),[changes,setChanges]=useState({}),[result,setResult]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const keys=['cgpa','projects','internships','backlogs'];
 useEffect(()=>{api('/students?limit=1').then(d=>setBaseline(d.students[0]||null)).catch(e=>setError(e.message))},[]);
 async function compare(e){e.preventDefault();setBusy(true);setError('');try{setResult(await api('/simulations',{method:'POST',body:JSON.stringify({changes})}))}catch(e){setError(e.message)}finally{setBusy(false)}}
 return <><div className="welcome-row"><div><span className="eyebrow">HYPOTHETICAL PROFILE</span><h1>Career simulator</h1><p>Compare changes using the model from your latest saved check.</p></div></div><section className="panel workspace-panel">{error&&<p className="inline-error">{error}</p>}{baseline?<form onSubmit={compare}><div className="workspace-grid">{keys.map(k=><label key={k}>{label(k)}<input type="number" min="0" max={k==='cgpa'?10:k.includes('score')?100:100} step={k==='cgpa'?'0.01':'1'} value={changes[k]??baseline[k]??''} onChange={e=>{setChanges({...changes,[k]:e.target.value});setResult(null)}}/></label>)}</div><button className="button-primary" disabled={busy}>Compare scenario</button> <button type="button" className="button-secondary" onClick={()=>{setChanges({});setResult(null)}}>Reset</button></form>:<p>Complete a placement check to start.</p>}{result&&<div className="workspace-result"><h2>{Math.round(result.baseline*100)}% → {Math.round(result.scenario*100)}%</h2><p>Change {result.difference_pp} percentage points · Model {result.model_version}</p><p>{result.demo_model?'Synthetic demo model · ':''}{result.data_source}</p>{result.warnings.map(w=><p key={w}>{w}</p>)}<p>Hypothetical changes are not saved to your profile.</p></div>}</section></>;
}
export default function WorkspacePage({page}){
 const cfg=configs[page];
 const [form,setForm]=useState({}),[data,setData]=useState(null),[active,setActive]=useState(null),[answers,setAnswers]=useState({}),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [catalog,setCatalog]=useState(null);
 useEffect(()=>{if(page==='Skill tests')api('/assessments/catalog').then(d=>setCatalog(d.categories)).catch(e=>setError(e.message))},[page]);
 const available=catalog?.[form.category]?.[form.difficulty]||0;
 function initial(){return Object.fromEntries(cfg.fields.map(k=>[k,Array.isArray(fields[k])?fields[k][0]:'']))}
 async function refresh(){const path={'Career roadmap':'/career-plans','Skill tests':'/assessments/history','Mock interviews':'/interviews','Resume analyzer':'/resume-reports','Portfolio analyzer':'/portfolio-reports','Placement drives':'/drives','Companies & drives':'/drives','My applications':'/applications','Applications & outcomes':'/applications','Progress':'/progress','Training & skill gaps':'/admin/analytics','Notifications':'/notifications','Question bank':'/admin/questions','Learning resources':'/resources','Model versions':'/admin/model-versions'}[page];if(path){try{setData(await api(path))}catch(e){setError(e.message)}}}
 useEffect(()=>{setForm(initial());refresh()},[page]);
 async function submit(e){e.preventDefault();setBusy(true);setError('');try{let body={...form};for(const k of ['hours','duration','count','min_cgpa','max_backlogs'])if(k in body)body[k]=Number(body[k]);
 if(page==='Skill tests'&&(!available||body.count>available))throw Error('Choose a question count available for this category and difficulty.');
 if(page==='Skill tests'||page==='Mock interviews')body.count=Number(body.count);
 if(page==='Resume analyzer'){const fd=new FormData();Object.entries(body).forEach(([k,v])=>fd.append(k,k==='consent'?String(!!v):v));body=fd}
 const out=await api(cfg.endpoint,{method:'POST',body:body instanceof FormData?body:JSON.stringify(body)});
 setActive(out);setAnswers({});await refresh()
 }catch(e){setError(e.message)}finally{setBusy(false)}}
 async function action(path,body,method='POST'){setError('');try{const out=await api(path,{method,...(method==='GET'?{}:{body:JSON.stringify(body)})});setActive(out);await refresh();return out}catch(e){setError(e.message)}}
 const records=data&&page!=='Progress'?Object.values(data).find(Array.isArray)||[]:[];
 const [Icon,description]=guides[page]||[GraduationCap,'Review and manage records for this workspace.'];
 return <><div className="welcome-row"><div><span className="eyebrow">GRADPATH AI</span><h1>{page}</h1><p>{description}</p></div></div><section className="panel workspace-panel"><div className="form-title"><span><Icon size={22}/></span><div><h2>{cfg.fields.length?'Set up '+page.toLowerCase():'Workspace overview'}</h2><p>{cfg.fields.length?'Choose your options below.':'Your current saved information.'}</p></div></div>{error&&<p className="inline-error" role="alert">{error}</p>}{cfg.fields.length>0&&<form onSubmit={submit}><div className="workspace-grid">{cfg.fields.map(k=><Field key={k} name={k} value={form[k]} change={v=>setForm(f=>({...f,[k]:v}))}/>)}</div>{page==='Skill tests'&&<p>{available} questions available for this selection.</p>}<div className="workspace-actions"><button className="button-primary" disabled={busy||(page==='Skill tests'&&!available)}>{busy?'Working…':page==='Career roadmap'?'Generate roadmap':page==='Skill tests'||page==='Mock interviews'?'Start session':page==='Companies & drives'?'Create drive':'Analyze'}</button></div></form>}
 {active?.questions&&page==='Skill tests'&&active.status==='active'&&<form onSubmit={e=>{e.preventDefault();action('/assessments/'+active.id+'/submit',{answers:Object.fromEntries(Object.entries(answers).map(([k,v])=>[k,Number(v)]))})}}>{active.questions.map(q=><fieldset key={q.id}><legend>{q.question}</legend>{q.options.map((o,i)=><label key={o}><input required type="radio" name={q.id} onChange={()=>setAnswers(a=>({...a,[q.id]:i}))}/> {o}</label>)}</fieldset>)}<p>Expires {new Date(active.expires_at).toLocaleTimeString()}</p><button className="button-primary">Submit test</button></form>}
 {page==='Mock interviews'&&active?.status==='active'&&active.questions&&<form onSubmit={e=>{e.preventDefault();action('/interviews/'+active.id+'/answers',{answer:answers.text}).then(()=>setAnswers({}))}}><h3>{active.questions[active.answers.length]}</h3><textarea required minLength={10} value={answers.text||''} onChange={e=>setAnswers({text:e.target.value})}/><button className="button-primary">Submit answer</button></form>}
 {active?.plan&&<Plan plan={active.plan} action={action}/>}
 {active&&!active.plan&&!active.questions&&(page==='Resume analyzer'?<ResumeReport report={active} action={action}/>:<Result value={active}/>)}
 </section>
 <section className="panel workspace-panel"><h2>Saved records</h2>{!records.length&&<p>No records yet.</p>}{records.map((r,i)=><article className="workspace-record" key={r.id||i}>
 {page==='Career roadmap'?<Plan plan={r} action={action}/>:<>
 <b>{r.title||r.target_role||r.role||r.category||r.kind||r.stage||r.url||r.prediction||'Record'}</b>
 <p>{r.created_at||r.deadline||r.status||''}</p>
 {page==='Placement drives'&&<><p>{r.company} · {r.role} · Deadline {r.deadline}</p><button className="button-secondary" onClick={()=>action('/drives/'+r.id+'/eligibility',{},'GET')}>Check eligibility</button> <button className="button-primary" onClick={()=>action('/drives/'+r.id+'/apply',{})}>Apply</button></>}
 {page==='Companies & drives'&&<form onSubmit={e=>{e.preventDefault();const f=new FormData(e.target);action('/admin/drives/'+r.id,Object.fromEntries(f),'PATCH')}}><label>Title<input name="title" required defaultValue={r.title}/></label><label>Deadline<input name="deadline" type="date" required defaultValue={r.deadline}/></label><label>Status<select name="status" defaultValue={r.status}><option>open</option><option>closed</option></select></label><button>Update drive</button></form>}
 {page==='Applications & outcomes'&&<select defaultValue="" onChange={e=>action('/admin/applications/'+r.id,{stage:e.target.value},'PATCH')}><option value="" disabled>Update stage</option>{['Shortlisted','Interviewed','Offer Received','Placed','Rejected','Withdrawn'].map(s=><option key={s}>{s}</option>)}</select>}
 {page==='Notifications'&&<><p>{r.message}</p>{!r.read_at&&<button onClick={()=>action('/notifications/'+r.id,{},'PATCH')}>Mark read</button>}</>}
 {page==='Notifications'&&r.status==='assigned'&&<button onClick={()=>action('/training/'+r.id,{},'PATCH')}>Mark training complete</button>}
 {page==='Mock interviews'&&r.status==='active'&&<button onClick={()=>setActive(r)}>Continue</button>}
 {page==='Learning resources'&&<a href={r.url} target="_blank" rel="noreferrer">{r.topic} · Official learning resource</a>}
 {page==='Question bank'&&<p>{r.category} · {r.difficulty} · {r.question} · Answer {r.options[r.answer]}</p>}
 {page==='Model versions'&&<><p>{r.name} · {r.source} · {r.version}</p><button onClick={()=>action('/admin/model-versions/'+r.version+'/activate',{})}>Activate version</button></>}
 {page==='Resume analyzer'&&<ResumeReport report={r} action={action}/>}
 {page==='Portfolio analyzer'&&<><p>{r.language||'Language unavailable'}</p>{r.feedback?.map(f=><p key={f}>{f}</p>)}</>}
 {page==='Skill tests'&&<><p>Score {r.score}/{r.total}</p>{r.feedback?.map((f,i)=><p key={i}>{f.question} · {f.correct?'Correct':'Incorrect'} · {f.explanation}</p>)}{!r.profile_confirmed&&<button onClick={()=>action('/assessments/'+r.id+'/confirm',{})}>Confirm score for profile history</button>}</>}
 {page==='Progress'&&<Result value={r}/>}
 </>}
 </article>)}
 {data&&!records.length&&page==='Training & skill gaps'&&<><Result value={data}/><Training action={action}/></>}
 {page==='Question bank'&&<QuestionEditor action={action}/>}
 {data&&page==='Progress'&&<Progress data={data} onError={setError}/>}
 </section></>;
}
function Plan({plan,action}){return <><h3>{plan.target_role} · {plan.duration} days</h3><p>Gaps {plan.skill_gaps.join(', ')||'None identified'}</p>{plan.tasks.map(t=><div className="workspace-record" key={t.id}><b>Week {t.week} · {t.title}</b><p>{t.exercise} {t.criterion}</p><a href={t.resource} target="_blank" rel="noreferrer">Learning resource</a><form onSubmit={e=>{e.preventDefault();const fd=new FormData(e.target);action('/career-plans/'+plan.id+'/tasks/'+t.id,{status:t.status==='complete'?'pending':'complete',evidence:fd.get('evidence')},'PATCH')}}><input name="evidence" type="url" placeholder="HTTPS evidence link" defaultValue={t.evidence}/><button>{t.status==='complete'?'Reopen':'Mark complete'}</button></form></div>)}</>}
function Training({action}){return <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.target);action('/admin/training',Object.fromEntries(f))}}><input name="user_id" required placeholder="Student ID"/><input name="title" required placeholder="Training task"/><button className="button-primary">Assign training</button></form>}
function QuestionEditor({action}){return <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.target);action('/admin/questions',{category:f.get('category'),difficulty:f.get('difficulty'),question:f.get('question'),options:[0,1,2,3].map(i=>f.get('option'+i)),answer:Number(f.get('answer')),explanation:f.get('explanation')})}}><h3>Add a question</h3><div className="workspace-grid"><label>Category<select name="category">{fields.category.map(c=><option key={c}>{c}</option>)}</select></label><label>Difficulty<select name="difficulty">{fields.difficulty.map(c=><option key={c}>{c}</option>)}</select></label><label>Question<input name="question" required/></label>{[0,1,2,3].map(i=><label key={i}>Option {i+1}<input name={'option'+i} required/></label>)}<label>Correct option<select name="answer">{[0,1,2,3].map(i=><option value={i} key={i}>{i+1}</option>)}</select></label><label>Explanation<input name="explanation" required/></label></div><button className="button-primary">Add question</button></form>}
function ResumeReport({report,action}){return <div className="resume-report"><div className="resume-meter"><div><span>REQUIREMENT COVERAGE</span><strong>{report.match_percent}%</strong></div><div className="history-bar"><i style={{width:report.match_percent+'%'}}/></div><p>Share of catalog requirements found in the resume. This is not a hiring probability.</p></div><div className="resume-skills">{report.requirements?.map(r=><article key={r.skill} className={r.matched?'matched':'missing'}><b>{r.skill}</b><span>{r.matched?'Found':'Missing'}</span>{r.evidence&&<small>{r.evidence}</small>}</article>)}</div><details><summary>Review extracted profile</summary><form onSubmit={e=>{e.preventDefault();const f=new FormData(e.target);const profile=Object.fromEntries([...f].map(([k,v])=>[k,String(v).split('\n').map(x=>x.trim()).filter(Boolean)]));action('/resume-reports/'+report.id,{profile},'PATCH')}}><div className="workspace-grid">{['skills','education','projects','experience'].map(k=><label key={k}>{label(k)}<textarea name={k} defaultValue={(report.profile?.[k]||[]).join('\n')}/></label>)}</div><button className="button-primary">Save corrections</button></form></details></div>}
function Result({value}){return <div className="workspace-result"><h3>Result</h3>{Object.entries(value).filter(([k])=>!['id','user_id','rubric_terms','answers'].includes(k)).map(([k,v])=><div className="result-entry" key={k}><b>{label(k)}</b>{v&&typeof v==='object'?<pre>{JSON.stringify(v,null,2)}</pre>:<span>{String(v??'—')}</span>}</div>)}</div>}
function Progress({data,onError}){
 const rows=[...(data.assessments||[])].reverse();
 return <div className="workspace-result"><h2>Placement history</h2>
 {!rows.length?<p>Complete a placement check to start your history.</p>:<div className="progress-history">{rows.map(r=><div key={r.id}><span>{r.created_at?.slice(0,10)} · {r.model_version||'Legacy model'} {r.demo_model?'· Synthetic demo':''}</span><div className="history-bar"><i style={{width:Math.round(r.probability*100)+'%'}}/></div><b>{Math.round(r.probability*100)}%</b></div>)}</div>}
 <h3>Learning progress</h3>{(data.plans||[]).map(p=><p key={p.id}>{p.target_role} · {p.tasks.filter(t=>t.status==='complete').length}/{p.tasks.length} self-reported tasks</p>)}
 {(data.tests||[]).map(t=><p key={t.id}>{t.category} · {t.score}/{t.total}</p>)}
 <p>{(data.interviews||[]).filter(i=>i.status==='complete').length} interviews completed</p>
 <button className="button-primary" onClick={()=>download('/reports/readiness','gradpath-readiness.pdf').catch(e=>onError(e.message))}>Download readiness report</button></div>
}
