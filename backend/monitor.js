const R=6371008.8;
const rad=x=>x*Math.PI/180;
export function distance(a,b){
  const h=Math.sin(rad(b[0]-a[0])/2)**2+Math.cos(rad(a[0]))*Math.cos(rad(b[0]))*Math.sin(rad(b[1]-a[1])/2)**2;
  return 2*R*Math.asin(Math.sqrt(Math.min(1,h)));
}
export function routePosition(point,route){
  const scale=Math.cos(rad(point[0]));
  const xy=([lat,lng])=>[rad(((lng-point[1]+540)%360)-180)*R*scale,rad(lat-point[0])*R];
  let deviation=Infinity,remaining=0,tail=0;
  for(let i=route.length-2;i>=0;i--){
    const [x,y]=xy(route[i]),[endX,endY]=xy(route[i+1]);
    const dx=endX-x,dy=endY-y;
    const t=Math.max(0,Math.min(1,(-x*dx-y*dy)/(dx*dx+dy*dy||1)));
    const offset=Math.hypot(x+t*dx,y+t*dy);
    const segment=distance(route[i],route[i+1]);
    if(offset<deviation){deviation=offset;remaining=tail+segment*(1-t);}
    tail+=segment;
  }
  return {deviation,remaining};
}
function bearing(a,b){
  const delta=rad(b[1]-a[1]);
  return (Math.atan2(Math.sin(delta)*Math.cos(rad(b[0])),Math.cos(rad(a[0]))*Math.sin(rad(b[0]))-Math.sin(rad(a[0]))*Math.cos(rad(b[0]))*Math.cos(delta))*180/Math.PI+360)%360;
}
export function monitor(journey,point,thresholds){
  const position=[point.lat,point.lng],previous=journey.trusted;
  const {deviation,remaining}=routePosition(position,journey.route);
  if(point.accuracy>65) return {state:journey.state,poorAccuracy:true};
  const elapsed=previous?Math.max(1,(point.time-previous.time)/1000):0;
  const step=previous?distance([previous.lat,previous.lng],position):0;
  const speed=point.speed ?? (elapsed?step/elapsed:0);
  const heading=point.heading ?? (previous&&step>5?bearing([previous.lat,previous.lng],position):previous?.derivedHeading??0);
  const significant=deviation-point.accuracy>=thresholds.significant;
  const continuous=previous&&elapsed<=25;
  const deviationSince=significant?(continuous?journey.deviationSince??point.time:point.time):null;
  const deviationSeconds=deviationSince===null?0:(point.time-deviationSince)/1000;
  const confirmed=Boolean(significant&&continuous&&journey.confirmed);
  const destinationDistance=distance(position,journey.route.at(-1));
  const stats={deviation,deviationSeconds,speed,speedChange:Math.abs(speed-(previous?.derivedSpeed??speed)),
    headingChange:previous?Math.abs((heading-previous.derivedHeading+540)%360-180):0,
    stopSeconds:speed<1&&continuous?(journey.stats?.stopSeconds??0)+elapsed:0,
    progress:previous&&elapsed?((journey.stats?.destinationDistance??destinationDistance)-destinationDistance)*5/elapsed:0,
    accuracy:point.accuracy,destinationDistance};
  let state='on-route',event;
  if(significant){
    if(confirmed) state='detour-confirmed';
    else if(deviationSeconds>=thresholds.persistent){state='escalated';if(!journey.escalated&&continuous)event='escalation';}
    else if(deviationSeconds>=15){state='awaiting-confirmation';if(!journey.warned||!continuous)event='warning';}
    else state='significant-deviation';
  } else if(deviation-point.accuracy>=thresholds.minor) state='minor-deviation';
  return {state,event,confirmed,deviationSince,stats,remaining,travelled:(journey.travelled??0)+(continuous?step:0),
    warned:significant&&Boolean(event||continuous&&journey.warned),
    escalated:significant&&Boolean(event==='escalation'||continuous&&journey.escalated),
    trusted:{...point,derivedSpeed:speed,derivedHeading:heading},poorAccuracy:false};
}
