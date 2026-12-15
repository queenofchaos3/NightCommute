import {useEffect,useRef,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import {LocateFixed,Play,Pause,RotateCcw,Siren,CheckCircle2,Share2,Route as RouteIcon} from 'lucide-react';
import RouteMap from './RouteMap';
import {Badge,Head,ErrorBox,alertText,distanceText,format,useSession} from './App';
import {samplePoint,scenarios} from './simulation';

function LocateInput({label,input,set,allowGps,run}){
  const {call}=useSession();
  const [matches,setMatches]=useState([]);
  function locate(){
    run(()=>new Promise((resolve,reject)=>{
      if(!navigator.geolocation)return reject(new Error('Geolocation requires HTTPS or localhost.'));
      navigator.geolocation.getCurrentPosition(({coords})=>{
        set({label:'Current location',position:[coords.latitude,coords.longitude]});setMatches([]);resolve();
      },reject,{enableHighAccuracy:true,timeout:10000});
    }));
  }
  function search(){
    run(async()=>{
      const raw=input.label.trim();
      const coordinate=raw.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
      if(coordinate){const position=coordinate.slice(1).map(Number);
        if(Math.abs(position[0])>90||Math.abs(position[1])>180)throw new Error('Coordinates are out of range.');
        set({label:raw,position});setMatches([]);return;
      }
      if(!raw)throw new Error('Enter a place name or coordinates.');
      const places=await call('/geocode?q='+encodeURIComponent(raw));
      setMatches(places);
      if(!places.length)throw new Error('No matching places found.');
    });
  }
  return <div className="place"><label>{label}<input value={input.label} placeholder="Place name or latitude, longitude" onChange={e=>{set({label:e.target.value});setMatches([]);}}/></label>
    <div className="actions"><button className="secondary" onClick={search} type="button">Find place</button>{allowGps&&<button className="secondary" type="button" onClick={locate}><LocateFixed size={15}/> Current location</button>}</div>
    {input.position&&<small className="success">Selected · {input.position.map(value=>value.toFixed(5)).join(', ')}</small>}{matches.map((place,index)=><button key={index} className="place-result secondary" onClick={()=>{set(place);setMatches([]);}}>{place.label}</button>)}
  </div>;
}
export function Plan(){
  const {call,refresh}=useSession(),navigate=useNavigate();
  const [from,setFrom]=useState({label:''}),[to,setTo]=useState({label:''}),[plan,setPlan]=useState(null);
  const [consent,setConsent]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [mode,setMode]=useState('walk'),[showSample,setShowSample]=useState(false);
  const run=async fn=>{setError('');setBusy(true);try{await fn();}catch(error){setError(error.message||'Location access failed.');}finally{setBusy(false);}};
  const route=()=>run(async()=>{
    if(!from.position||!to.position)throw new Error('Select an origin and destination first.');
    const result=await call('/route',{body:{from:from.position,to:to.position,mode}});
    const google=new URL('https://www.google.com/maps/dir/');
    google.search=new URLSearchParams({api:'1',origin:from.position.join(','),destination:to.position.join(','),
      travelmode:({walk:'walking',drive:'driving',cycle:'bicycling'})[mode]});
    setPlan({...result,origin:from.label.slice(0,100),destination:to.label.slice(0,100),directions:google.toString()});
  });
  async function loadSample(){await run(async()=>{const p=await call('/sample');setPlan(null);setFrom({label:p.origin,position:p.route[0]});setTo({label:p.destination,position:p.route.at(-1)});setShowSample(true);});}
  return <><Head eyebrow="JOURNEYS" title="Plan a journey" description="Choose your starting point and destination before you travel."/><ErrorBox message={error}/>
    <div className="columns plan-grid"><section className="panel"><h2>Route details</h2>
      <LocateInput label="Origin" input={from} set={value=>{setFrom(value);setPlan(null);}} allowGps run={run}/>
      <LocateInput label="Destination" input={to} set={value=>{setTo(value);setPlan(null);}} run={run}/>
      <label>How are you travelling?<select value={mode} onChange={e=>{setMode(e.target.value);setPlan(null);}}>
        <option value="walk">Walking</option><option value="drive">Driving</option><option value="cycle">Cycling</option>
      </select></label>
      <div className="actions"><button disabled={busy} onClick={route}><RouteIcon size={16}/> Generate route</button><button disabled={busy} className="secondary" onClick={loadSample}>Use Bengaluru stops</button></div>
      {showSample&&<small>DSCE to Banashankari Metro Station. Generate a route for your travel mode.</small>}
      {plan&&<><div className="route-estimate"><strong>{distanceText(plan.distance)}</strong><span>{plan.duration<60?'<1':Math.round(plan.duration/60)} min · {mode==='walk'?'Walking':mode==='cycle'?'Cycling':'Driving'}</span>
        <small>{plan.source} · Typical travel time · <a href={plan.directions} target="_blank" rel="noopener noreferrer">Compare in Google Maps</a></small></div>
        {plan.checkLocations&&<p className="warning">This route is considerably longer than the straight-line distance ({distanceText(plan.directDistance)}). Check the selected locations and travel mode before starting.</p>}
        <label className="check"><input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)}/> I consent to foreground GPS tracking for this trip.</label>
        <button disabled={!consent||busy} onClick={()=>run(async()=>{await call('/journeys',{body:{...plan,mode:'live',consent:true}});refresh();navigate('/journey');})}><Play size={16}/> Start live journey</button></>}
    </section><section className="panel map-panel"><RouteMap route={plan?.route}/></section></div></>;
}
function Movement({j,alerts}){
  const statistics=[
    ['Speed',j.stats?(j.stats.speed*3.6).toFixed(1)+' km/h':'—'],['Travelled',distanceText(j.travelled)],
    ['Remaining',distanceText(j.remaining??j.distance)],['Duration',j.mode==='simulation'?(j.simulationTime||0)+' s':Math.max(0,Math.round((Date.now()-Date.parse(j.createdAt))/1000))+' s'],
    ['Route deviation',distanceText(j.stats?.deviation)],['GPS accuracy',distanceText(j.latest?.accuracy)],
    ['Last update',format(j.latest?.observedAt)],['Status',j.state.replaceAll('-',' ')]
  ];
  return <section className="panel"><div className="section-head"><h2>Movement</h2></div>
    {j.poorAccuracy&&<p className="warning">GPS accuracy is too low for a reliable deviation reading.</p>}
    <dl className="movement">{statistics.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {alerts.length>0&&<div className="event-list"><h3>Journey alerts</h3>{alerts.map(a=><p key={a._id}>{alertText(a)}</p>)}</div>}</section>;
}
export function JourneyView(){
  const {call,socket,sos,refresh}=useSession();
  const [j,setJourney]=useState(null),[sample,setSample]=useState(null),[available,setAvailable]=useState(false),[error,setError]=useState('');
  const [path,setPath]=useState([]),[playing,setPlaying]=useState(false),[tracking,setTracking]=useState(false);
  const [scenario,setScenario]=useState('normal'),[speed,setSpeed]=useState(10),[busy,setBusy]=useState(false),[alerts,setAlerts]=useState([]);
  const [share,setShare]=useState(''),[shareConsent,setShareConsent]=useState(false),[loaded,setLoaded]=useState(false);
  const [practice,setPractice]=useState(false);
  const simulation=j?.mode==='simulation';
  const lock=useRef(false),clock=useRef(0),journeyRef=useRef(null);
  const update=value=>{journeyRef.current=value;clock.current=value?.simulationTime??0;setJourney(value);};
  useEffect(()=>{
    let active=true;
    Promise.all([call('/journeys/active'),call('/sample')]).then(async ([journey,route])=>{
      const recorded=journey?await call('/journeys/'+journey._id+'/path'):null;
      if(!active)return;
      if(recorded)setPath(recorded);
      update(journey);setSample(route);setAvailable(true);
    }).catch(error=>{if(active)setError(error.message);}).finally(()=>{if(active)setLoaded(true);});
    return ()=>{active=false;};
  },[call]);
  useEffect(()=>{
    if(!socket||!j?._id)return;
    let active=true;
    const loadAlerts=()=>call('/alerts').then(items=>{if(active)setAlerts(items.filter(a=>a.journey===j._id));}).catch(()=>{});
    loadAlerts();socket.on('alert',loadAlerts);
    return ()=>{active=false;socket.off('alert',loadAlerts);};
  },[socket,j?._id,call]);
  const send=async point=>{
    const current=journeyRef.current;
    if(lock.current||!current)return;
    lock.current=true;
    try{
      let next;
      if(socket?.connected){
        const response=await socket.timeout(5000).emitWithAck('location',{journey:current._id,point});
        if(response.error)throw new Error(response.error);
        next=response.journey;
      }else next=await call('/journeys/'+current._id+'/location',{body:point});
      if(journeyRef.current?._id!==next._id||journeyRef.current.status!=='active')return;
      update(next);setError('');
      if(!next.poorAccuracy)setPath(old=>[...old.slice(-1999),[point.lat,point.lng]]);
    }catch(error){setError(error.message);setPlaying(false);setTracking(false);}
    finally{lock.current=false;}
  };
  useEffect(()=>{
    if(!playing||!simulation||j?.status!=='active')return;
    const timer=setInterval(()=>{
      const time=clock.current+5;
      if(time>3600){setPlaying(false);return;}
      void send(samplePoint(j.route,time,scenario));
    },Math.max(260,5000/speed));
    return ()=>clearInterval(timer);
  },[playing,simulation,j?._id,j?.status,scenario,speed,socket]);
  useEffect(()=>{
    if(!tracking||simulation||j?.status!=='active')return;
    if(!navigator.geolocation){setError('Location requires HTTPS or localhost.');setTracking(false);return;}
    const watch=navigator.geolocation.watchPosition(({coords,timestamp})=>void send({
      lat:coords.latitude,lng:coords.longitude,accuracy:coords.accuracy,speed:coords.speed,heading:coords.heading,timestamp
    }),error=>{setError(error.message);setTracking(false);},{enableHighAccuracy:true,maximumAge:0,timeout:15000});
    return ()=>navigator.geolocation.clearWatch(watch);
  },[tracking,simulation,j?._id,j?.status,socket]);
  async function run(fn){
    setBusy(true);setError('');
    try{await fn();}catch(error){setError(error.message);}
    finally{setBusy(false);}
  }
  async function start(){
    await run(async()=>{const next=await call('/journeys',{body:{...sample,mode:'simulation',consent:true}});setPath([]);setAlerts([]);update(next);setPlaying(true);refresh();});
  }
  async function finish(status,reset=false){
    setPlaying(false);setTracking(false);
    await run(async()=>{
      if(j?.status==='active') update(await call('/journeys/'+j._id+'/finish',{body:{status}}));
      if(reset){setPath([]);setAlerts([]);update(null);}
      setShare('');refresh();
    });
  }
  const active=j?.status==='active',practiceVisible=simulation||(!active&&practice);
  return <><Head title="Journey monitor" description="Follow your route, check your position, and manage safety alerts."/>
    <ErrorBox message={error}/>
    {loaded&&!available&&<p className="muted">Reload this page to retry the connection.</p>}
    {!active&&loaded&&<section className="panel empty"><RouteIcon/><b>No active journey</b><div className="actions"><Link className="button" to="/plan">Plan a journey</Link><button className="secondary" onClick={()=>setPractice(!practice)}>{practice?'Hide practice controls':'Practice a journey'}</button></div></section>}
    {(active||practiceVisible)&&<><div className="columns monitor-grid"><section className="panel map-panel">
      <div className="section-head"><div><h2>{j?.destination??sample?.destination??'Bengaluru sample'}</h2><small>{j?.origin??sample?.origin}</small></div>{j&&<Badge tone={j.state==='escalated'?'red':j.state.includes('deviation')||j.state==='awaiting-confirmation'?'amber':'green'}>{j.state.replaceAll('-',' ')}</Badge>}</div>
      <RouteMap route={j?.route??sample?.route} latest={j?.latest} path={path}/>
      {practiceVisible&&<><p className="muted">Practice uses a recorded-style route and keeps emergency messages in the app. Send a real test message from Trusted contacts.</p><div className="sim-controls">
        <label>Scenario<select value={scenario} onChange={event=>setScenario(event.target.value)}>{scenarios.map(([id,label])=><option value={id} key={id}>{label}</option>)}</select></label>
        <label>Speed<select value={speed} onChange={event=>setSpeed(Number(event.target.value))}>{[1,5,10,15].map(value=><option key={value} value={value}>{value}×</option>)}</select></label>
        <div className="actions">{!active&&<button disabled={busy||!sample} onClick={start}><Play size={15}/> Start practice</button>}
          {active&&<button onClick={()=>setPlaying(!playing)}>{playing?<Pause size={15}/>:<Play size={15}/>} {playing?'Pause':'Resume'}</button>}
          {j&&<button className="secondary" disabled={busy} onClick={()=>finish('ended',true)}><RotateCcw size={15}/> Reset</button>}</div>
      </div></>}
      {active&&<div className="actions journey-controls">
        {!simulation&&<button className="secondary" onClick={()=>setTracking(!tracking)}><LocateFixed size={16}/> {tracking?'Pause GPS':'Enable GPS'}</button>}
        <button className="secondary" disabled={busy||!j.deviationSince||j.confirmed} onClick={()=>run(async()=>update(await call('/journeys/'+j._id+'/confirm',{body:{}})))}>Confirm safe detour</button>
        <button className="secondary" disabled={busy} onClick={()=>finish('arrived')}><CheckCircle2 size={16}/> Confirm safe arrival</button>
        <button className="secondary" disabled={busy} onClick={()=>finish('ended')}>End journey</button>
        <button className="danger" onClick={sos}><Siren size={16}/> Trigger SOS</button>
      </div>}
      {simulation&&scenario==='sos'&&active&&<p className="muted">Use Trigger SOS to preview the alert flow.</p>}
      {simulation&&scenario==='arrival'&&active&&<p className="muted">When the marker reaches the destination, select Confirm safe arrival.</p>}
      </section>{j?<Movement j={j} alerts={alerts}/>:<section className="panel"><h2>Bengaluru practice route</h2><p>Follow the moving marker and try the safety controls.</p></section>}</div>
      {active&&<section className="panel sharing"><div className="section-head"><h2><Share2 size={17}/> Share live journey</h2></div>
        <label className="check"><input type="checkbox" checked={shareConsent} onChange={e=>setShareConsent(e.target.checked)}/> I consent to sharing this trip and its latest location with anyone who has the link.</label>
        <div className="actions"><button disabled={!shareConsent||busy} onClick={()=>run(async()=>{
          const result=await call('/journeys/'+j._id+'/share',{body:{consent:true}});setShare(location.origin+'/share/'+result.code);
        })}>Create private link</button><button className="secondary" disabled={busy} onClick={()=>run(async()=>{await call('/journeys/'+j._id+'/share',{method:'DELETE'});setShare('');})}>Revoke access</button></div>
        {share&&<label>Sharing URL<input readOnly value={share} onFocus={e=>e.target.select()}/></label>}
      </section>}</>}
  </>;
}

