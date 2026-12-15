import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {io} from 'socket.io-client';
import mongoose from 'mongoose';
import {samplePoint} from '../frontend/src/simulation.js';

const run=process.env.NIGHTCOMMUTE_INTEGRATION==='1';
const base='http://127.0.0.1:3011/api';
const uri='mongodb://127.0.0.1:27017/nightcommute_test_'+randomBytes(6).toString('hex');
const ml='http://127.0.0.1:8011';
async function raw(path,{body,token,method}={}){
  const response=await fetch(base+path,{method:method??(body===undefined?'GET':'POST'),
    headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},
    body:body===undefined?undefined:JSON.stringify(body)});
  return {status:response.status,data:response.status===204?null:await response.json()};
}
async function api(path,options={},status=200){
  const result=await raw(path,options);
  assert.equal(result.status,status,JSON.stringify(result.data));
  return result.data;
}
async function wait(check){
  for(let count=0;count<180;count++){
    try{if(await check())return;}catch{}
    await new Promise(resolve=>setTimeout(resolve,180));
  }
  throw new Error('Service did not become ready');
}
test('MongoDB, authentication, simulation, alerts, ML, fallback, and sharing end to end',{skip:!run,timeout:110000},async()=>{
  const python=process.platform==='win32'?'.venv/Scripts/python.exe':'.venv/bin/python';
  const model=spawn(python,['-m','uvicorn','app:app','--app-dir','ml-service','--host','127.0.0.1','--port','8011','--no-access-log'],{stdio:'inherit'});
  const server=spawn(process.execPath,['backend/server.js'],{env:{...process.env,PORT:'3011',MONGO_URI:uri,ML_URL:ml,
    JWT_SECRET:randomBytes(40).toString('hex'),REAL_EMAIL:'false'},stdio:'inherit'});
  let socket,connection;
  try{
    await wait(async()=>(await api('/health')).ml);
    const demo=await api('/auth/login',{body:{email:'demo@nightcommute.test',password:'NightCommuteDemo2026!'}});
    assert.equal(demo.user.demo,true);
    const credentials={email:'integration@example.test',name:'Test Traveller',password:'LocalTestPassword123!'};
    const first=await api('/auth/register',{body:credentials},201);
    const auth={token:first.token};
    assert.equal(first.user.role,'traveller');
    await api('/admin/overview',auth,403);
    await api('/route',{...auth,body:{from:[12.91,77.56],to:[12.91,77.56],mode:'walk'}},422);
    assert.equal((await api('/auth/login',{body:credentials})).user.email,credentials.email);
    await api('/auth/login',{body:{...credentials,password:'IncorrectPassword'}},401);
    await api('/contacts',{},401);
    const stranger=await api('/auth/register',{body:{...credentials,email:'other@example.test'}},201);
    const contact={name:'Test Contact',email:'emergency@example.test',relationship:'Friend',
      phone:'+1 202 555 0102',preference:'both',enabled:true,primary:true};
    const c=await api('/contacts',{...auth,body:contact},201);
    await api('/contacts/'+c._id+'/test-delivery',{...auth,body:{channel:'sms'}},409);
    assert.equal((await api('/contacts',auth)).length,1);
    await api('/contacts/'+c._id,{token:stranger.token,method:'DELETE'},404);
    assert.equal((await api('/contacts/'+c._id,{...auth,method:'PUT',body:{...contact,name:'Updated Contact'}})).name,'Updated Contact');
    const sample=await api('/sample');
    const create=()=>api('/journeys',{...auth,body:{...sample,mode:'simulation',consent:true}},201);
    const j=await create(),root='/journeys/'+j._id;
    await api(root,{token:stranger.token},404);
    await api('/journeys',{...auth,body:{...sample,mode:'simulation',consent:true}},409);
    const share=()=>api(root+'/share',{...auth,body:{consent:true}});
    const one=await share();
    assert.equal((await api('/shared/'+one.code)).traveller,credentials.name);
    await api(root+'/share',{...auth,method:'DELETE'},204);
    await api('/shared/'+one.code,{},404);
    const two=await share();
    connection=await mongoose.createConnection(uri).asPromise();
    await connection.collection('users').updateOne({email:credentials.email},{$set:{role:'admin'}});
    assert.equal((await api('/profile',auth)).role,'admin');
    assert.equal((await api('/admin/overview',auth)).travellers,1);
    await connection.collection('shares').updateMany({},{$set:{expiresAt:new Date(0)}});
    await api('/shared/'+two.code,{},404);
    const activeShare=await share();
    socket=io(base.replace('/api',''),{auth:{token:first.token},reconnection:false});
    await new Promise((resolve,reject)=>{socket.once('connect',resolve);socket.once('connect_error',reject);});
    const normal=await socket.timeout(5000).emitWithAck('location',{journey:j._id,point:samplePoint(sample.route,5,'normal')});
    assert.equal(normal.journey.state,'on-route');
    assert.ok(normal.journey.prediction?.probabilities);
    const metrics=await api('/ml/metrics',auth);
    assert.equal(metrics.dataset.records,6600);
    assert.equal((await fetch(ml+'/predict',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,422);
    const update=(time,scenario='persistent',overrides={})=>api(root+'/location',{...auth,body:{...samplePoint(sample.route,time,scenario),...overrides}});
    const poor=await update(10,'normal',{accuracy:150});
    assert.equal(poor.poorAccuracy,true);
    assert.equal(poor.latest.time,5000);
    assert.equal((await api(root+'/path',auth)).length,1);
    await api(root+'/path',{token:stranger.token},404);
    for(let time=15;time<=90;time+=5)await update(time);
    const alerts=await api('/alerts',auth);
    assert.equal(alerts.filter(a=>a.type==='warning').length,1);
    const escalations=alerts.filter(a=>a.type==='escalation');
    assert.equal(escalations.length,1);
    assert.deepEqual(escalations[0].deliveries.map(d=>d.status),['simulated','simulated']);
    assert.ok(escalations[0].mapLink);
    assert.equal((await api('/alerts/'+escalations[0]._id,{...auth,method:'PATCH',body:{}})).acknowledged,true);
    const sos=await api('/sos',{...auth,body:{}});
    assert.equal((await api('/sos',{...auth,body:{}}))._id,sos._id);
    assert.equal((await api(root+'/finish',{...auth,body:{status:'arrived'}})).state,'safe-arrival');
    await api('/shared/'+activeShare.code,{},404);
    assert.equal((await api('/journeys',auth))[0].status,'arrived');
    const second=await create(),next='/journeys/'+second._id;
    model.kill();
    await wait(async()=>!(await api('/health')).ml);
    for(let time=5;time<=95;time+=5){
      const state=await api(next+'/location',{...auth,body:samplePoint(sample.route,time,'persistent')});
      assert.equal(state.prediction,null);
      if(time===40) assert.equal((await api(next+'/confirm',{...auth,body:{}})).state,'detour-confirmed');
    }
    let secondAlerts=(await api('/alerts',auth)).filter(a=>a.journey===second._id);
    assert.equal(secondAlerts.filter(a=>a.type==='warning').length,1);
    assert.equal(secondAlerts.filter(a=>a.type==='escalation').length,0);
    for(let time=100;time<=225;time+=5){
      await api(next+'/location',{...auth,body:samplePoint(sample.route,time,time<115?'normal':'persistent',
      )});
    }
    // Begin another continuous off-route episode to verify mandatory escalation with no model service.
    for(let time=230;time<=305;time+=5){
      const point=samplePoint(sample.route,time,'normal');
      point.lat+=.004;
      await api(next+'/location',{...auth,body:point});
    }
    secondAlerts=(await api('/alerts',auth)).filter(a=>a.journey===second._id);
    assert.equal(secondAlerts.filter(a=>a.type==='escalation').length,1);
    await api('/contacts/'+c._id,{...auth,method:'DELETE'},204);
    assert.equal((await api('/contacts',auth)).length,0);
  } finally {
    socket?.close();
    server.kill();model.kill();
    if(connection){await connection.dropDatabase();await connection.close();}
  }
});
