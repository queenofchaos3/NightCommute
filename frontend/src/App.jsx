import {useCallback,useEffect,useMemo,useState,createContext,useContext} from 'react';
import {Routes,Route,Link,NavLink,Navigate,useNavigate,useParams} from 'react-router-dom';
import {ShieldCheck,Route as RouteIcon,LayoutDashboard,Users,Siren,History,Settings,LogOut,ArrowRight,Radio,MapPin,Navigation,Menu,X} from 'lucide-react';
import {io} from 'socket.io-client';
import {request} from './api';
import RouteMap from './RouteMap';
import {Plan,JourneyView} from './Journey';
import {Contacts,Alerts,HistoryPage,Admin,Profile} from './Records';

const Context=createContext();
export const useSession=()=>useContext(Context);
export function useLoad(path,version=0){
  const {call}=useSession();
  const [state,set]=useState({data:null,error:''});
  useEffect(()=>{
    let alive=true;
    call(path).then(data=>{if(alive)set({data,error:''});}).catch(error=>{if(alive)set(old=>({...old,error:error.message}));});
    return ()=>{alive=false;};
  },[path,version,call]);
  return state;
}
export const format=value=>value?new Date(value).toLocaleString():'—';
export const alertText=alert=>alert.type==='movement'?'Unusual movement detected. Check your position and route.':alert.reason;
export const distanceText=value=>Number.isFinite(value)?(value>=1000?(value/1000).toFixed(2)+' km':Math.round(value)+' m'):'—';
export function Badge({children,tone=''}){return <span className={'badge '+tone}>{children}</span>;}
export function Head({eyebrow,title,description,children}){
  return <header className="page-head"><div>{eyebrow&&<p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1>{description&&<p>{description}</p>}</div>{children}</header>;
}
export function ErrorBox({message}){return message?<p className="error" role="alert">{message}</p>:null;}
const links=[['/dashboard','Overview',LayoutDashboard],['/plan','Plan journey',RouteIcon],['/journey','Live journey',Navigation],
  ['/contacts','Trusted contacts',Users],['/alerts','Safety centre',Siren],['/history','Journey history',History],
  ['/settings','Settings',Settings]];
function Brand(){return <Link className="brand" to="/"><span className="brand-icon"><ShieldCheck size={21}/></span>Night<span>Commute</span></Link>;}
function Shell({children}){
  const {user,logout,health,sos}=useSession();
  const [open,setOpen]=useState(false);
  return <div className="shell">
    <aside className={open?'side open':'side'}><Brand/><p className="nav-title">WORKSPACE</p>
      <nav>{links.map(([to,label,Icon])=><NavLink key={to} onClick={()=>setOpen(false)} to={to}><Icon size={17}/>{label}</NavLink>)}
      {user.role==='admin'&&<NavLink to="/admin" onClick={()=>setOpen(false)}><ShieldCheck size={17}/> Admin dashboard</NavLink>}</nav>
      <div className="side-bottom"><div className="avatar">{user.name.slice(0,1)}</div><div><b>{user.name}</b><small>{user.demo?'Demonstration account':'Traveller'}</small></div><button className="icon-btn" aria-label="Log out" onClick={logout}><LogOut size={18}/></button></div>
    </aside>
    <div className="workspace"><div className="topbar"><button className="icon-btn nav-toggle" aria-label="Toggle navigation" onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button>
      <span className="top-label"><span className="dot"/> NIGHTCOMMUTE</span><Badge tone={health?.database?'green':'amber'}><Radio size={13}/> {health?.database?'Service online':'Connection pending'}</Badge>
      <button className="danger small" onClick={sos}><Siren size={16}/> SOS</button>
    </div><main>{children}</main></div>
  </div>;
}
function Landing(){
  const {user}=useSession();
  const [step,setStep]=useState(0);
  const features=[[RouteIcon,'Plan a route','Choose a walking, cycling or driving route.'],
    [Users,'Keep someone in the loop','Share your journey with a trusted contact.'],
    [ShieldCheck,'Get a route warning','Check in if you drift from your route.']];
  const [Feature,title,detail]=features[step];
  return <div className="landing"><div className="landing-nav"><Brand/><div className="actions">
    {user?<Link className="button" to="/dashboard">Traveller dashboard <ArrowRight size={16}/></Link>:<><Link className="button secondary" to="/login">Sign in</Link><Link className="button" to="/register">Create account <ArrowRight size={16}/></Link></>}</div></div>
    <div className="hero"><div><h1>Get home.<br/><em>Stay connected.</em></h1><p>Plan your journey, share your location with someone you trust, and get a timely check-in if you leave your route.</p>
    <div className="actions"><Link className="button" to="/dashboard">Open traveller dashboard <ArrowRight size={17}/></Link>
    {!user&&<Link className="button secondary" to="/login?demo=1">Try sample account</Link>}</div></div>
    <div className="hero-visual"><div className={'hero-map stage-'+step} aria-hidden="true"><div className="hero-grid"/><div className="hero-track"/><span className="hero-pin"><MapPin size={25}/></span>
      <div className="hero-float"><Feature size={23}/><div><b>{title}</b><small>{detail}</small></div></div></div>
    <div className="feature-picker" aria-label="Explore journey features">{features.map(([Icon,label],i)=><button key={label} onClick={()=>setStep(i)} aria-pressed={step===i}><Icon size={17}/>{label}</button>)}</div></div></div>
    <footer>NightCommute · Traveller safety · SDG 11</footer></div>;
}
function Auth({register=false}){
  const {authenticate}=useSession();
  const navigate=useNavigate();
  const demo=new URLSearchParams(location.search).has('demo');
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function submit(event){
    event.preventDefault();setBusy(true);setError('');
    const input=Object.fromEntries(new FormData(event.currentTarget));
    try{const user=await authenticate(register?'register':'login',input);navigate(user.role==='admin'?'/admin':'/dashboard');}
    catch(error){setError(error.message);}
    finally{setBusy(false);}
  }
  return <div className="auth-page"><Brand/><form className="panel auth" onSubmit={submit}><Head title={register?'Create your account':'Welcome back'}/>
    {register&&<label>Full name<input required name="name" maxLength={80} autoComplete="name"/></label>}
    <label>Email address<input type="email" required name="email" defaultValue={!register&&demo?'demo@nightcommute.test':''} autoComplete="email"/></label>
    <label>Password<input type="password" required minLength={8} name="password" defaultValue={!register&&demo?'NightCommuteDemo2026!':''} autoComplete={register?'new-password':'current-password'}/></label>
    <ErrorBox message={error}/><button disabled={busy}>{busy?'Please wait…':register?'Register':'Sign in'} <ArrowRight size={16}/></button>
    <p>{register?<Link to="/login">Already registered? Sign in</Link>:<Link to="/register">New to NightCommute? Create an account</Link>}</p>
  </form></div>;
}
function Dashboard(){
  const {user,revision,health}=useSession();
  const active=useLoad('/journeys/active',revision),journeys=useLoad('/journeys',revision),contacts=useLoad('/contacts'),alerts=useLoad('/alerts',revision);
  const j=active.data;
  return <><Head eyebrow="OVERVIEW" title={'Welcome, '+user.name.split(' ')[0]} description="Your journeys, trusted contacts, and safety alerts."><Link className="button" to="/plan"><Navigation size={17}/> Plan a journey</Link></Head>
    <ErrorBox message={active.error||journeys.error||alerts.error||contacts.error}/>
    <div className="tiles"><div className="panel stat"><Navigation/><small>Journey status</small><strong>{j?j.state.replaceAll('-',' '):'No active journey'}</strong></div>
      <div className="panel stat"><Users/><small>Trusted contacts</small><strong>{contacts.data?.length??'—'}</strong></div>
      <div className="panel stat"><Siren/><small>Unacknowledged alerts</small><strong>{alerts.data?.filter(a=>!a.acknowledged).length??'—'}</strong></div>
      <div className="panel stat"><Radio/><small>Safety service</small><strong>{health?.database?'Online':'Connecting'}</strong></div></div>
    <div className="columns"><section className="panel"><div className="section-head"><h2>Current journey</h2>{j&&<Badge tone="green">Active</Badge>}</div>
      {j?<><RouteMap route={j.route} latest={j.latest}/><Link className="button secondary" to="/journey">Open journey <ArrowRight size={15}/></Link></>:<div className="empty"><MapPin/><b>No journey in progress</b><Link className="button secondary" to="/journey">Open journey monitor</Link></div>}</section>
      <section className="panel"><div className="section-head"><h2>Recent journeys</h2><Link to="/history">View history</Link></div>
        {journeys.data?.slice(0,4).map(item=><div className="list-row" key={item._id}><div><b>{item.destination}</b><small>{format(item.createdAt)}</small></div><Badge>{item.status}</Badge></div>)}
        {journeys.data?.length===0&&<p className="muted">No journeys recorded yet.</p>}<div className="section-head subhead"><h2>Recent alerts</h2><Link to="/alerts">View alerts</Link></div>
        {alerts.data?.slice(0,3).map(item=><div className="list-row" key={item._id}><b>{item.type}</b><small>{format(item.createdAt)}</small></div>)}
        {alerts.data?.length===0&&<p className="muted">No safety alerts yet.</p>}</section></div></>;
}
function Shared(){
  const {code}=useParams();
  const [state,set]=useState({data:null,error:''});
  useEffect(()=>{
    let active=true;
    async function refresh(){
      try{const data=await request('/shared/'+encodeURIComponent(code));if(active)set({data,error:''});}
      catch(error){if(active)set({data:null,error:error.message});}
    }
    refresh();const timer=setInterval(refresh,4000);
    return ()=>{active=false;clearInterval(timer);};
  },[code]);
  const j=state.data;
  return <div className="shared"><Brand/><Head title={j?j.traveller+"'s journey":'Live journey sharing'}/><ErrorBox message={state.error}/>
    {j&&<><p>{j.destination} · {j.state.replaceAll('-',' ')} · {j.mode==='simulation'?'Practice · ':''}{distanceText(j.remaining)} remaining</p><p>Last update {format(j.latest?.observedAt)}</p><RouteMap route={j.route} latest={j.latest}/>{j.alerts.map((a,i)=><p key={i}>{format(a.createdAt)} · {alertText(a)}</p>)}</>}</div>;
}
export default function App(){
  const [session,setSession]=useState(()=>{try{return JSON.parse(localStorage.getItem('nightcommute-session'));}catch{return null;}});
  const [health,setHealth]=useState(null),[revision,setRevision]=useState(0),[notice,setNotice]=useState('');
  const token=session?.token;
  const save=useCallback(value=>{
    setSession(value);
    if(value)localStorage.setItem('nightcommute-session',JSON.stringify(value));
    else localStorage.removeItem('nightcommute-session');
  },[]);
  const call=useCallback(async(path,options={})=>{
    try{return await request(path,{...options,token});}
    catch(error){if(error.status===401&&token)save(null);throw error;}
  },[token,save]);
  const refresh=useCallback(()=>setRevision(value=>value+1),[]);
  const socket=useMemo(()=>token?io({auth:{token},autoConnect:false}):null,[token]);
  useEffect(()=>{
    if(!socket)return;
    const alerted=alert=>{setNotice(alertText(alert));refresh();};
    socket.on('alert',alerted);socket.connect();
    return ()=>{socket.off('alert',alerted);socket.disconnect();};
  },[socket,refresh]);
  useEffect(()=>{
    let active=true;
    const poll=()=>request('/health').then(data=>{if(active)setHealth(data);}).catch(()=>{if(active)setHealth(null);});
    poll();const timer=setInterval(poll,12000);return ()=>{active=false;clearInterval(timer);};
  },[]);
  const sos=useCallback(async()=>{
    if(!window.confirm('Send a safety alert to your enabled trusted contacts?'))return;
    try{const result=await call('/sos',{body:{}});setNotice(result.mode==='simulation'?'SOS preview recorded in the Safety centre.':'SOS recorded. Check the Safety centre for delivery status.');refresh();}
    catch(error){setNotice(error.message);}
  },[call,refresh]);
  const context={user:session?.user,authenticate:async(type,body)=>{const result=await request('/auth/'+type,{body});save(result);return result.user;},
    logout:()=>save(null),updateUser:user=>save({token,user}),call,health,socket,refresh,revision,sos};
  const privatePage=element=>session?<Shell>{element}</Shell>:<Navigate to="/login" replace/>;
  return <Context.Provider value={context}>{notice&&<div className="toast" role="status">{notice}<button className="icon-btn" aria-label="Dismiss notification" onClick={()=>setNotice('')}><X size={18}/></button></div>}
    <Routes><Route path="/" element={<Landing/>}/><Route path="/login" element={<Auth key="login"/>}/><Route path="/register" element={<Auth key="register" register/>}/>
    <Route path="/share/:code" element={<Shared/>}/>
    <Route path="/dashboard" element={privatePage(<Dashboard/>)}/><Route path="/plan" element={privatePage(<Plan/>)}/>
    <Route path="/journey" element={privatePage(<JourneyView/>)}/><Route path="/simulation" element={<Navigate replace to="/journey"/>}/>
    <Route path="/contacts" element={privatePage(<Contacts/>)}/><Route path="/alerts" element={privatePage(<Alerts/>)}/>
    <Route path="/history" element={privatePage(<HistoryPage/>)}/><Route path="/analytics" element={<Navigate replace to="/dashboard"/>}/>
    <Route path="/admin" element={privatePage(session?.user.role==='admin'?<Admin/>:<Navigate replace to="/dashboard"/>)}/>
    <Route path="/settings" element={privatePage(<Profile/>)}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes></Context.Provider>;
}
