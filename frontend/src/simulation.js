export const scenarios=[
  ['normal','Normal journey'],['noise','Minor GPS fluctuations'],['diversion','Traffic diversion'],
  ['detour','Benign detour'],['significant','Significant route deviation'],['persistent','Persistent route deviation'],
  ['uturn','Unexpected U-turn'],['stop','Prolonged stop'],['sos','Manual SOS'],['arrival','Safe arrival']
];
export function samplePoint(route,time,scenario){
  let progress=Math.min(1,time/270),offset=0;
  if(scenario==='uturn'&&time>50) progress=Math.max(.02,(100-time)/270);
  if(scenario==='stop'&&time>40&&time<180) progress=40/270;
  if(scenario==='stop'&&time>=180) progress=Math.min(1,(time-140)/270);
  if(scenario==='arrival') progress=Math.min(1,time/90);
  if(scenario==='persistent'&&time>=20&&time<=150) offset=385;
  if(scenario==='significant'&&time>=20&&time<=50) offset=320;
  if(scenario==='detour'&&time>=20&&time<=80) offset=160;
  if(scenario==='diversion'&&time>=20&&time<=95) offset=135;
  if(scenario==='noise') offset=31*Math.sin(time*2.31);
  const index=progress*(route.length-1),left=Math.min(route.length-2,Math.floor(index)),weight=index-left;
  const a=route[left],b=route[left+1];
  return {lat:a[0]+(b[0]-a[0])*weight+offset/111195,lng:a[1]+(b[1]-a[1])*weight,
    accuracy:scenario==='noise'?24:9,simulationTime:time};
}
