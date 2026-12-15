import {useState} from 'react';
import {Link} from 'react-router-dom';
import {Users,Plus,Trash2,Pencil,Check,MessageSquare,QrCode} from 'lucide-react';
import {Badge,Head,ErrorBox,alertText,useLoad,useSession,format,distanceText} from './App';

const blank={name:'',relationship:'',phone:'',email:'',preference:'both',enabled:true,primary:false,consent:false};
const deliveryStatus=status=>({simulated:'Preview only','smtp-accepted':'Accepted by email server',queued:'Queued by SMS provider',
  pending:'Sending request',sent:'Sent by provider',delivered:'Delivered',failed:'Failed',undelivered:'Undelivered',accepted:'Accepted by provider'})[status]??status;
const smsDraft=(phone,message)=>'sms:'+phone.replace(/[^+\d]/g,'')+'?body='+encodeURIComponent(message);
const testText='NightCommute test message. No emergency action is needed.';
export function Contacts(){
  const {call,health,user}=useSession();
  const [rev,setRev]=useState(0),[edit,setEdit]=useState(null),[error,setError]=useState(''),[info,setInfo]=useState(''),[busy,setBusy]=useState(false);
  const [verification,setVerification]=useState(null),[code,setCode]=useState('');
  const [qr,setQr]=useState(null);
  const {data,error:loadError}=useLoad('/contacts',rev);
  const run=async fn=>{setBusy(true);setError('');setInfo('');try{await fn();setRev(x=>x+1);}catch(error){setError(error.message);}finally{setBusy(false);}};
  const field=(key,value)=>setEdit({...edit,[key]:value});
  const verifyPath=(contactId,channel)=>'/contacts/'+contactId+'/verify'+(channel==='sms'?'-sms':'');
  const sendCode=(contact,channel)=>run(async()=>{
    await call(verifyPath(contact._id,channel),{body:{}});setCode('');setVerification({id:contact._id,channel});
    setInfo('Ask your contact for the verification code they received.');
  });
  return <><Head eyebrow="SAFETY NETWORK" title="Trusted contacts" description="Choose who receives your SOS and persistent deviation alerts.">
    <button onClick={()=>setEdit({...blank})}><Plus size={17}/> Add contact</button></Head><ErrorBox message={error||loadError}/>{info&&<p className="success">{info}</p>}
    {edit&&<form className="panel contact-form" onSubmit={e=>{e.preventDefault();run(async()=>{
      await call(edit._id?'/contacts/'+edit._id:'/contacts',{body:edit,method:edit._id?'PUT':'POST'});setEdit(null);
    });}}><h2>{edit._id?'Edit contact':'New contact'}</h2><div className="form-grid">
      {['name','relationship','phone','email'].map(key=><label className="capitalize" key={key}>{key}<input required value={edit[key]} type={key==='email'?'email':key==='phone'?'tel':'text'} onChange={e=>field(key,e.target.value)}/></label>)}
      <label>Notification channels<select value={edit.preference} onChange={e=>field('preference',e.target.value)}><option value="both">Email and SMS</option><option value="email">Email</option><option value="sms">SMS</option></select></label></div>
      {[['enabled','Enable notifications'],['primary','Set as primary contact'],['consent','This contact agreed to receive alerts by the selected channels']].map(([key,label])=><label className="check" key={key}><input type="checkbox" checked={edit[key]} onChange={e=>field(key,e.target.checked)}/>{label}</label>)}
      <div className="actions"><button disabled={busy}>Save contact</button><button type="button" className="secondary" onClick={()=>setEdit(null)}>Cancel</button></div>
    </form>}
    {verification&&<form className="panel contact-form" onSubmit={e=>{e.preventDefault();run(async()=>{
      await call(verifyPath(verification.id,verification.channel)+'/check',{body:{code}});setVerification(null);setInfo('Contact channel verified.');
    });}}><label>Verification code<input inputMode="numeric" pattern="[0-9]{4,10}" autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value)} required/></label>
      <div className="actions"><button disabled={busy}>Verify code</button><button type="button" className="secondary" onClick={()=>setVerification(null)}>Cancel</button></div></form>}
    <section className="panel"><h2><Users size={18}/> Your contacts</h2>
      <p className="muted">Open an SMS draft on your phone or scan a code from this screen. Tap Send in your messaging app.</p>
      {qr&&<div className="qr-preview"><img src={qr.src} width={192} height={192} alt="QR code for a NightCommute SMS test draft"/>
        <div><b>Text draft for {qr.name}</b><p>Scan with your phone camera. If your phone shows the draft as text, use your messaging app to send it.</p><button className="secondary" onClick={()=>setQr(null)}>Close code</button></div></div>}
      {data?.length===0&&<p className="muted">No contacts added yet.</p>}
      {data?.map(c=><div className="list-row contact-row" key={c._id}><div><b>{c.name}</b><small>{c.relationship} · {c.email} · {c.phone}</small></div>
        <div className="actions">{c.primary&&<Badge>Primary</Badge>}<Badge tone={c.enabled?'green':''}>{c.enabled?'Enabled':'Disabled'}</Badge>
          {c.verified&&<Badge tone="green">Email verified</Badge>}
          {c.smsVerified&&<Badge tone="green">Phone verified</Badge>}
          {!!c.phone&&c.enabled&&!user.demo&&c.consent&&c.preference!=='email'&&<>
            <a className="button secondary" href={smsDraft(c.phone,testText)}><MessageSquare size={16}/> Open SMS draft</a>
            <button className="secondary" onClick={()=>run(async()=>{
              const {default:QRCode}=await import('qrcode');
              const src=await QRCode.toDataURL('SMSTO:'+c.phone.replace(/[^+\d]/g,'')+':'+testText,{width:192,margin:2});
              setQr({name:c.name,src});
            })}><QrCode size={16}/> Show SMS QR</button></>}
          {c.consent&&c.enabled&&!user.demo&&[['email',health?.realEmail,c.verified],['sms',health?.realSms,c.smsVerified]].filter(([channel,ready])=>ready&&(c.preference===channel||c.preference==='both')).map(([channel,,verified])=>
            <button key={channel} className="secondary" disabled={busy} onClick={()=>verified?run(async()=>{
              if(!confirm('Send a real NightCommute test message to '+c.name+'?'))return;
              const result=await call('/contacts/'+c._id+'/test-delivery',{body:{channel}});setInfo(deliveryStatus(result.status));
            }):sendCode(c,channel)}>{verified?'Send test '+channel:'Verify '+channel}</button>)}
          <button className="icon-btn" aria-label={'Edit '+c.name} onClick={()=>setEdit({...c})}><Pencil size={17}/></button>
          <button className="icon-btn" aria-label={'Delete '+c.name} disabled={busy} onClick={()=>{if(confirm('Delete '+c.name+' from your trusted contacts?'))run(()=>call('/contacts/'+c._id,{method:'DELETE'}));}}><Trash2 size={17}/></button>
        </div></div>)}</section></>;
}
export function Alerts(){
  const {call,revision,refresh,sos}=useSession();
  const {data,error}=useLoad('/alerts',revision);
  const [failure,setFailure]=useState('');
  async function acknowledge(id){
    try{await call('/alerts/'+id,{method:'PATCH',body:{}});refresh();}
    catch(error){setFailure(error.message);}
  }
  return <><Head eyebrow="SAFETY" title="Safety centre" description="Review warnings, emergency alerts, and notification attempts."><button className="danger" onClick={sos}>Trigger SOS</button></Head>
    <ErrorBox message={error||failure}/>{data?.length===0&&<div className="panel empty"><b>No alerts recorded yet</b><Link to="/journey">Open journey monitor</Link></div>}
    <div className="stack">{data?.map(a=><article className="panel" key={a._id}><div className="section-head"><h2 className="capitalize">{a.type==='deliveryTest'?'Test message':a.type}</h2></div>
      <p>{alertText(a)}</p><p className="muted">{a.traveller} · {format(a.createdAt)}{a.destination?' · '+a.destination:''}</p>
      {a.point&&<p>Recorded {format(a.point.observedAt)} · {distanceText(a.point.accuracy)} accuracy · <a href={a.mapLink} target="_blank" rel="noopener noreferrer">Open location map</a></p>}
      {a.deliveries.map(d=><details key={d._id}><summary>{d.channel.toUpperCase()} · {d.recipient} · {deliveryStatus(d.status)}</summary><pre>{d.preview}</pre>
        {a.mode==='live'&&d.status==='simulated'&&d.channel==='sms'&&<a className="button secondary" href={smsDraft(d.recipient,d.preview)}>Open SMS draft</a>}
        {d.channel==='sms'&&['accepted','queued','sending','sent','pending'].includes(d.status)&&<button className="secondary" onClick={async()=>{
          try{await call('/deliveries/'+d._id+'/refresh',{body:{}});refresh();}catch(error){setFailure(error.message);}
        }}>Check delivery</button>}</details>)}
      {(a.type==='escalation'||a.type==='sos')&&!a.deliveries.length&&<p className="muted">No enabled contact channels were recorded for this alert.</p>}
      {a.acknowledged?<Badge tone="green"><Check size={14}/> Acknowledged</Badge>:<button className="secondary" onClick={()=>acknowledge(a._id)}>Acknowledge</button>}
    </article>)}</div></>;
}
export function HistoryPage(){
  const {revision}=useSession();
  const {data,error}=useLoad('/journeys',revision);
  return <><Head eyebrow="JOURNEYS" title="Journey history" description="Review your previous trips and their final status."/><ErrorBox message={error}/><section className="panel">
    {data?.length===0&&<p className="muted">No journeys yet.</p>}
    {data?.map(j=><div className="list-row" key={j._id}><div><b>{j.origin} → {j.destination}</b><small>{format(j.createdAt)} · {j.mode==='simulation'?'Practice · ':''}{distanceText(j.travelled??0)} travelled</small></div>
      <Badge tone={j.status==='arrived'?'green':''}>{j.state.replaceAll('-',' ')}</Badge></div>)}
  </section></>;
}
export function Admin(){
  const {health,revision}=useSession();
  const {data,error}=useLoad('/admin/overview',revision);
  const stats=[['Traveller accounts',data?.travellers],['Active live journeys',data?.activeJourneys],['Open emergency alerts',data?.openAlerts]];
  return <><Head title="Admin dashboard" description="Monitor service health and message delivery across the workspace."/><ErrorBox message={error}/>
    <div className="tiles">{stats.map(([label,count])=><div className="panel stat" key={label}><small>{label}</small><strong>{count??'—'}</strong></div>)}</div>
    <div className="columns"><section className="panel"><h2>Service health</h2><p>Database · {health?.database?'Online':'Unavailable'}</p>
      <p>Movement checks · {health?.ml?'Online':'Route checks only'}</p><p>Email · {health?.realEmail?'Configured':'Setup required'}</p>
      <p>Automatic SMS · {health?.realSms?'Configured':'Setup required'}</p></section>
      <section className="panel"><h2>Message delivery</h2>{data&&Object.keys(data.deliveries).length===0&&<p>No messages recorded yet.</p>}
        {Object.entries(data?.deliveries??{}).map(([status,count])=><div className="list-row" key={status}><span>{deliveryStatus(status)}</span><strong>{count}</strong></div>)}
      </section></div></>;
}
export function Profile(){
  const {user,call,updateUser,health}=useSession();
  const [name,setName]=useState(user.name),[status,setStatus]=useState(''),[error,setError]=useState('');
  return <><Head eyebrow="ACCOUNT" title="Settings" description="Manage your traveller profile and review service availability."/>
    <form className="panel profile" onSubmit={async e=>{e.preventDefault();setStatus('');setError('');
      try{updateUser(await call('/profile',{method:'PATCH',body:{name}}));setStatus('Profile saved.');}catch(error){setError(error.message);}
    }}><h2>Your profile</h2><label>Display name<input value={name} required maxLength={80} onChange={e=>setName(e.target.value)}/></label>
      <label>Email address<input readOnly value={user.email}/></label><ErrorBox message={error}/>{status&&<p className="success">{status}</p>}<button>Save profile</button>
    </form><section className="panel chart"><h2>Service status</h2><p>MongoDB · {health?.database?'Connected':'Unavailable'}</p>
      <p>Email alerts · {health?.realEmail?'Available to verified contacts':'Provider setup required'}</p>
      <p>Automatic SMS · {health?.realSms?'Available to verified contacts':'Provider setup required'}</p></section></>;
}
