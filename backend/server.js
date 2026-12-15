import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import {rateLimit} from 'express-rate-limit';
import {createServer} from 'node:http';
import {createHash,createHmac,randomBytes,randomInt} from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import axios from 'axios';
import nodemailer from 'nodemailer';
import {Server} from 'socket.io';
import {z} from 'zod';
import {User,Contact,Journey,Location,Prediction,Alert,Share,Delivery} from './models.js';
import {distance,monitor} from './monitor.js';
import {sample} from './sample.js';

const env=process.env;
const secret=env.JWT_SECRET;
if(!secret||secret.length<32) throw new Error('Run npm run setup or set JWT_SECRET (32+ characters).');
const origin=env.FRONTEND_ORIGIN||'http://localhost:5173';
const app=express();
const server=createServer(app);
const io=new Server(server,{cors:{origin},allowRequest:(request,done)=>{
  const source=request.headers.origin;
  done(null,!source||source===origin);
}});
const api=express.Router();
app.use(helmet(),cors({origin}),express.json({limit:'256kb'}));
app.use('/api',rateLimit({windowMs:60_000,limit:240}),api);
const failure=(status,message)=>Object.assign(new Error(message),{status});
const authLimit=rateLimit({windowMs:600_000,limit:30});
const hash=value=>createHash('sha256').update(value).digest('hex');
const token=()=>randomBytes(32).toString('base64url');
const sign=user=>jwt.sign({},secret,{subject:String(user._id),expiresIn:'7d',algorithm:'HS256'});
function identity(value){
  try {return jwt.verify(value,secret,{algorithms:['HS256']}).sub;}
  catch {throw failure(401,'Sign in to continue.');}
}
const name=z.string().trim().min(1).max(100);
const email=z.string().trim().email().max(254).transform(value=>value.toLowerCase());
const credentials=z.object({email,password:z.string().min(8).refine(value=>Buffer.byteLength(value)<=72,'Password exceeds 72 bytes')});
const contactSchema=z.object({name,relationship:name,phone:z.string().trim().regex(/^\+?[0-9 ()-]{7,24}$/),
  email,primary:z.boolean(),enabled:z.boolean(),consent:z.boolean().default(false),preference:z.enum(['email','sms','both'])});
const lat=z.number().finite().min(-90).max(90),lng=z.number().finite().min(-180).max(180);
const coordinate=z.tuple([lat,lng]);
const travelMode=z.enum(['walk','drive','cycle']);
const routeSchema=z.object({origin:name,destination:name,route:z.array(coordinate).min(2).max(5000),
  distance:z.number().positive().max(2e7),duration:z.number().positive().max(1e7),travelMode:travelMode.optional(),mode:z.enum(['live','simulation']),consent:z.literal(true)});
const gpsSchema=z.object({lat,lng,accuracy:z.number().min(0).max(100000),
  speed:z.number().min(0).max(300).nullish(),heading:z.number().min(0).max(360).nullish(),
  timestamp:z.number().int().nonnegative().optional(),simulationTime:z.number().int().min(1).max(86400).optional()});
const thresholds={minor:Number(env.MINOR_METRES)||100,significant:Number(env.SIGNIFICANT_METRES)||200,persistent:Number(env.PERSISTENT_SECONDS)||60};
const ml=axios.create({baseURL:env.ML_URL||'http://127.0.0.1:8000',timeout:950});
const publicUser=user=>({id:user._id,name:user.name,email:user.email,demo:user.demo,role:user.role});
const smtpReady=env.REAL_EMAIL==='true'&&env.SMTP_HOST&&env.SMTP_FROM;
const mail=smtpReady?nodemailer.createTransport({host:env.SMTP_HOST,port:Number(env.SMTP_PORT)||587,
  secure:Number(env.SMTP_PORT)===465,requireTLS:Number(env.SMTP_PORT)!==465,connectionTimeout:5000,
  greetingTimeout:5000,socketTimeout:8000,auth:env.SMTP_USER?{user:env.SMTP_USER,pass:env.SMTP_PASSWORD}:undefined}):null;
const smsReady=env.REAL_SMS==='true'&&/^AC[a-f0-9]{32}$/i.test(env.TWILIO_ACCOUNT_SID||'')&&Boolean(env.TWILIO_AUTH_TOKEN)
  &&/^VA[a-f0-9]{32}$/i.test(env.TWILIO_VERIFY_SERVICE_SID||'')&&Boolean(env.TWILIO_MESSAGING_SERVICE_SID||env.TWILIO_FROM);
const smsAuth={username:env.TWILIO_ACCOUNT_SID,password:env.TWILIO_AUTH_TOKEN};
const verifyUrl='https://verify.twilio.com/v2/Services/'+env.TWILIO_VERIFY_SERVICE_SID;
const messageUrl='https://api.twilio.com/2010-04-01/Accounts/'+env.TWILIO_ACCOUNT_SID+'/Messages';
const formPost=(url,fields)=>axios.post(url,new URLSearchParams(fields),{auth:smsAuth,timeout:8000,maxRedirects:0});
const deliveryLimit=rateLimit({windowMs:600_000,limit:8});
const phoneNumber=value=>value.replace(/[ ()-]/g,'');
const emailCodeHash=(id,code)=>createHmac('sha256',secret).update(id+':'+code).digest('hex');

api.get('/health',async(req,res)=>{
  const available=await ml.get('/health').then(r=>r.data.available).catch(()=>false);
  res.json({database:mongoose.connection.readyState===1,ml:available,realEmail:Boolean(mail),realSms:Boolean(smsReady)});
});
api.get('/sample',(req,res)=>res.json(sample));
api.post('/auth/register',authLimit,async(req,res)=>{
  const {name:display,email:address,password}=credentials.extend({name:name.max(80)}).parse(req.body);
  const user=await User.create({name:display,email:address,passwordHash:await bcrypt.hash(password,12)});
  res.status(201).json({user:publicUser(user),token:sign(user)});
});
api.post('/auth/login',authLimit,async(req,res)=>{
  const {email:address,password}=credentials.parse(req.body);
  const user=await User.findOne({email:address}).select('+passwordHash');
  if(!user||!await bcrypt.compare(password,user.passwordHash)) throw failure(401,'Email or password is incorrect.');
  res.json({user:publicUser(user),token:sign(user)});
});
api.get('/verify-contact/:token',async(req,res)=>{
  const contact=await Contact.findOneAndUpdate({verifyHash:hash(req.params.token),verifyUntil:{$gt:new Date()},consent:true},
    {$set:{verified:true},$unset:{verifyHash:1,verifyUntil:1}});
  if(!contact) throw failure(404,'Verification link has expired.');
  res.type('text').send('Email verified. The traveller can now notify you when real email delivery is configured.');
});
api.get('/shared/:token',async(req,res)=>{
  res.set('Cache-Control','no-store');
  const share=await Share.findOne({hash:hash(req.params.token),expiresAt:{$gt:new Date()}});
  if(!share) throw failure(404,'This sharing link is expired or has been revoked.');
  const j=await Journey.findOne({_id:share.journey,owner:share.owner,status:'active'});
  if(!j) throw failure(404,'This journey is no longer shared.');
  const user=await User.findById(share.owner);
  const alerts=await Alert.find({journey:j.id}).sort('-createdAt').limit(10).select('type reason createdAt -_id');
  res.json({traveller:user.name,destination:j.destination,route:j.route,latest:j.latest,state:j.state,status:j.status,
    remaining:j.remaining,distance:j.distance,mode:j.mode,alerts});
});
api.use((req,res,next)=>{req.owner=identity(req.get('Authorization')?.replace(/^Bearer /,''));res.set('Cache-Control','no-store');next();});
api.get('/profile',async(req,res)=>res.json(publicUser(await User.findById(req.owner))));
api.patch('/profile',async(req,res)=>{
  const data=z.object({name:name.max(80)}).parse(req.body);
  res.json(publicUser(await User.findByIdAndUpdate(req.owner,data,{new:true})));
});
api.get('/admin/overview',async(req,res)=>{
  if(!await User.exists({_id:req.owner,role:'admin'})) throw failure(403,'Administrator access required.');
  const [travellers,activeJourneys,openAlerts,deliveries]=await Promise.all([
    User.countDocuments({demo:false,role:{$ne:'admin'}}),Journey.countDocuments({mode:'live',status:'active'}),
    Alert.countDocuments({mode:'live',type:{$in:['sos','escalation']},acknowledged:false}),
    Delivery.aggregate([{$group:{_id:'$status',count:{$sum:1}}}])
  ]);
  res.json({travellers,activeJourneys,openAlerts,deliveries:Object.fromEntries(deliveries.map(item=>[item._id,item.count]))});
});
const owned=(Model,id,owner)=>Model.findOne({_id:id,owner}).then(value=>{
  if(!value) throw failure(404,'Record not found.');
  return value;
});
api.get('/contacts',async(req,res)=>res.json(await Contact.find({owner:req.owner}).sort('-primary name')));
api.post('/contacts',async(req,res)=>{
  const data=contactSchema.parse(req.body);
  if(data.primary) await Contact.updateMany({owner:req.owner},{$set:{primary:false}});
  res.status(201).json(await Contact.create({...data,owner:req.owner}));
});
api.put('/contacts/:id',async(req,res)=>{
  const contact=await owned(Contact,req.params.id,req.owner);
  const data=contactSchema.parse(req.body);
  if(data.email!==contact.email||!data.consent) Object.assign(contact,{verified:false,verifyHash:undefined,verifyUntil:undefined});
  if(data.phone!==contact.phone||!data.consent) contact.smsVerified=false;
  if(data.primary) await Contact.updateMany({owner:req.owner,_id:{$ne:contact.id}},{$set:{primary:false}});
  contact.set(data);
  res.json(await contact.save());
});
api.delete('/contacts/:id',async(req,res)=>{await (await owned(Contact,req.params.id,req.owner)).deleteOne();res.sendStatus(204);});
api.post('/contacts/:id/verify',deliveryLimit,async(req,res)=>{
  const contact=await owned(Contact,req.params.id,req.owner);
  const user=await User.findById(req.owner);
  if(!mail||user.demo||!contact.consent) throw failure(409,'Email verification requires an active email provider and contact consent.');
  const code=String(randomInt(100000,1000000));
  contact.verifyHash=emailCodeHash(contact.id,code);
  contact.verifyUntil=new Date(Date.now()+10*60_000);
  contact.verifyAttempts=0;
  await contact.save();
  const sent=await mail.sendMail({from:env.SMTP_FROM,to:contact.email,subject:'NightCommute contact verification',
    text:'If you agreed to receive NightCommute alerts, give the traveller this code: '+code+'. It expires in 10 minutes.'})
    .catch(()=>{throw failure(502,'The email provider rejected the verification request.');});
  if(!sent.accepted.length) throw failure(502,'The email provider did not accept the verification message.');
  res.json({requested:true});
});
api.post('/contacts/:id/verify/check',authLimit,async(req,res)=>{
  const {code}=z.object({code:z.string().regex(/^\d{6}$/)}).parse(req.body);
  const contact=await owned(Contact,req.params.id,req.owner);
  const filter={_id:contact.id,owner:req.owner,email:contact.email,consent:true,verifyUntil:{$gt:new Date()},verifyAttempts:{$lt:5}};
  const attempted=await Contact.findOneAndUpdate(filter,{$inc:{verifyAttempts:1}}).select('+verifyHash');
  if(!attempted||attempted.verifyHash!==emailCodeHash(contact.id,code)) throw failure(422,'Code incorrect or expired. Request a new code if needed.');
  const verified=await Contact.updateOne({_id:contact.id,email:contact.email,consent:true,verifyHash:attempted.verifyHash},
    {$set:{verified:true},$unset:{verifyHash:1,verifyUntil:1}});
  if(!verified.modifiedCount) throw failure(409,'Verification changed. Request a new code.');
  res.json({verified:true});
});
api.post('/contacts/:id/verify-sms',deliveryLimit,async(req,res)=>{
  const contact=await owned(Contact,req.params.id,req.owner);
  const user=await User.findById(req.owner);
  const to=phoneNumber(contact.phone);
  if(!smsReady||user.demo||!contact.consent) throw failure(409,'SMS verification requires an active SMS provider and contact consent.');
  if(!/^\+[1-9]\d{7,14}$/.test(to)) throw failure(422,'Enter the phone number with its country code, such as +91.');
  await formPost(verifyUrl+'/Verifications',{To:to,Channel:'sms'})
    .catch(()=>{throw failure(502,'The SMS provider could not start verification. Check the number and provider settings.');});
  res.json({requested:true});
});
api.post('/contacts/:id/verify-sms/check',authLimit,async(req,res)=>{
  const contact=await owned(Contact,req.params.id,req.owner);
  const user=await User.findById(req.owner);
  const {code}=z.object({code:z.string().regex(/^\d{4,10}$/)}).parse(req.body);
  if(!smsReady||user.demo||!contact.consent) throw failure(409,'SMS verification is unavailable.');
  const checked=await formPost(verifyUrl+'/VerificationCheck',{To:phoneNumber(contact.phone),Code:code}).catch(()=>null);
  if(checked?.data.status!=='approved') throw failure(422,'Code incorrect or expired. Request a new code if needed.');
  const verified=await Contact.updateOne({_id:contact.id,phone:contact.phone,consent:true},{smsVerified:true});
  if(!verified.matchedCount) throw failure(409,'The contact changed during verification.');
  res.json({verified:true});
});

const mapCache=new Map();
function limitProvider(){
  let queue=Promise.resolve(),last=0;
  return work=>{
    const task=queue.then(async()=>{
      await new Promise(resolve=>setTimeout(resolve,Math.max(0,1100-(Date.now()-last))));
      last=Date.now();
      return work();
    });
    queue=task.catch(()=>{});
    return task;
  };
}
const geocodeRequest=limitProvider(),routingRequest=limitProvider();
async function cached(key,fetchData){
  const hit=mapCache.get(key);
  if(hit&&hit.expires>Date.now()) return hit.value;
  const value=await fetchData();
  if(mapCache.size>=300) mapCache.delete(mapCache.keys().next().value);
  mapCache.set(key,{value,expires:Date.now()+3600_000});
  return value;
}
const mappingHeaders={'User-Agent':'NightCommute Academic Prototype/1.0'};
api.get('/geocode',rateLimit({windowMs:60_000,limit:12}),async(req,res)=>{
  const query=name.parse(req.query.q);
  const result=await cached('geo:'+query.toLowerCase(),()=>geocodeRequest(async()=>{
      const {data}=await axios.get('https://nominatim.openstreetmap.org/search',{params:{q:query,format:'jsonv2',limit:5},timeout:5000,headers:mappingHeaders});
      return data.map(place=>({label:place.display_name,position:[Number(place.lat),Number(place.lon)]}));
  })).catch(()=>{throw failure(503,'Place search is unavailable. Try coordinates or the Bengaluru sample.');});
  res.json(result);
});
api.post('/route',async(req,res)=>{
  const {from,to,mode}=z.object({from:coordinate,to:coordinate,mode:travelMode.default('walk')}).parse(req.body);
  const direct=distance(from,to);
  if(direct<15) throw failure(422,'Choose two different locations.');
  const path=[from,to].map(p=>[p[1],p[0]].join(',')).join(';');
  const [profile,segment]=({walk:['foot','foot'],drive:['car','driving'],cycle:['bike','cycling']})[mode];
  const route=await cached('route:'+mode+':'+path,()=>routingRequest(async()=>{
    const base=(mode==='drive'&&env.OSRM_ROUTE_URL)||'https://routing.openstreetmap.de/routed-'+profile+'/route/v1/'+segment;
    const {data}=await axios.get(base.replace(/\/$/,'')+'/'+path,{params:{overview:'full',geometries:'geojson',radiuses:'200;200'},timeout:6500,headers:mappingHeaders});
    const entry=data.routes?.[0];
    if(!entry||!Number.isFinite(entry.distance)||entry.distance<=0||!Number.isFinite(entry.duration)||entry.duration<=0)
      throw failure(422,'No '+mode+' route was found near both selected points.');
    const points=entry.geometry.coordinates.map(([x,y])=>[y,x]);
    if(distance(from,points[0])>210||distance(to,points.at(-1))>210) throw failure(422,'A selected point is too far from the route network.');
    return {route:points,distance:entry.distance,duration:entry.duration,travelMode:mode,directDistance:direct,
      checkLocations:entry.distance>direct*3&&entry.distance-direct>2000,source:'OpenStreetMap routing'};
  })).catch(error=>{
    if(error.status) throw error;
    if(['NoRoute','NoSegment'].includes(error.response?.data?.code)) throw failure(422,'No route was found near both points for this travel mode.');
    throw failure(503,'Routing is temporarily unavailable.');
  });
  res.json(route);
});
api.get('/journeys',async(req,res)=>res.json(await Journey.find({owner:req.owner}).sort('-createdAt').limit(40).select('origin destination status state mode distance travelled startedAt createdAt endedAt')));
api.get('/journeys/active',async(req,res)=>res.json(await Journey.findOne({owner:req.owner,status:'active'})));
api.post('/journeys',async(req,res)=>res.status(201).json(await Journey.create({...routeSchema.parse(req.body),owner:req.owner})));
api.get('/journeys/:id',async(req,res)=>res.json(await owned(Journey,req.params.id,req.owner)));
api.get('/journeys/:id/path',async(req,res)=>{
  const j=await owned(Journey,req.params.id,req.owner);
  const locations=await Location.find({owner:req.owner,journey:j.id,'point.accuracy':{$lte:65}})
    .sort('-createdAt').limit(2000).select('point.lat point.lng -_id').lean();
  res.json(locations.reverse().map(({point})=>[point.lat,point.lng]));
});

const locks=new Map();
function perOwner(owner,work){
  const predecessor=locks.get(owner)||Promise.resolve();
  const execution=predecessor.catch(()=>{}).then(work);
  locks.set(owner,execution);
  return execution.finally(()=>{if(locks.get(owner)===execution) locks.delete(owner);});
}
function assertActive(journey){if(journey.status!=='active') throw failure(409,'The journey has ended.');}
const reasons={warning:'Significant route deviation. Confirm that you are safe.',escalation:'Significant route deviation persisted without a safety confirmation.',
  sos:'The traveller requested emergency assistance.',movement:'Unusual movement detected. Check your position and route.',
  deliveryTest:'NightCommute test message. No emergency action is needed.'};
const channelsFor=contact=>contact.preference==='both'?['sms','email']:[contact.preference];
const verifiedChannel=(contact,channel)=>contact.consent&&(channel==='email'?mail&&contact.verified:smsReady&&contact.smsVerified);
async function createAlert(owner,journey,type){
  const user=await User.findById(owner);
  const point=journey?.latest;
  const mapLink=point?'https://www.openstreetmap.org/?mlat='+point.lat+'&mlon='+point.lng+'#map=17/'+point.lat+'/'+point.lng:undefined;
  const mode=user.demo||journey?.mode==='simulation'?'simulation':'live';
  const alert=await Alert.create({owner,journey:journey?.id,traveller:user.name,type,reason:reasons[type],point,destination:journey?.destination,mode,mapLink});
  if(type==='escalation'||type==='sos'){
    const contacts=await Contact.find({owner,enabled:true}).sort('-primary');
    const preview=[user.name+' — '+type.toUpperCase(),alert.createdAt.toISOString(),reasons[type],
      journey?.destination&&'Destination: '+journey.destination,point&&'Location accuracy: '+Math.round(point.accuracy)+' m',
      point&&'Location recorded: '+new Date(point.observedAt).toISOString(),mapLink].filter(Boolean).join('\n');
    for(const contact of contacts){
      const channels=channelsFor(contact);
      for(const channel of channels){
        const real=mode==='live'&&verifiedChannel(contact,channel);
        const delivery=await Delivery.create({owner,alert:alert.id,contact:contact.id,
          recipient:channel==='email'?contact.email:contact.phone,channel,preview,status:real?'pending':'simulated'});
        if(real) void sendDelivery(delivery);
      }
    }
  }
  io.to(owner).emit('alert',alert);
  return alert;
}
async function sendDelivery(delivery){
  let status='failed';
  let providerId;
  try {
    if(delivery.channel==='email'){
      const subject=delivery.preview.startsWith('TEST')?'NightCommute test notification':'NightCommute safety alert';
      const result=await mail.sendMail({from:env.SMTP_FROM,to:delivery.recipient,subject,text:delivery.preview});
      if(result.accepted.length) status='smtp-accepted';
    }else{
      const sender=env.TWILIO_MESSAGING_SERVICE_SID?{MessagingServiceSid:env.TWILIO_MESSAGING_SERVICE_SID}:{From:env.TWILIO_FROM};
      const {data}=await formPost(messageUrl+'.json',{...sender,To:phoneNumber(delivery.recipient),Body:delivery.preview});
      providerId=data.sid;
      status=data.status||'accepted';
    }
  } catch { /* Delivery state records the failure. */ }
  await Delivery.updateOne({_id:delivery.id},{$set:{status,providerId,checkedAt:new Date()}}).catch(()=>console.error('Could not update delivery status'));
  return status;
}
api.post('/contacts/:id/test-delivery',deliveryLimit,async(req,res)=>{
  const {channel}=z.object({channel:z.enum(['email','sms'])}).parse(req.body);
  const [user,contact]=await Promise.all([User.findById(req.owner),owned(Contact,req.params.id,req.owner)]);
  if(user.demo||!contact.enabled||!channelsFor(contact).includes(channel)||!verifiedChannel(contact,channel))
    throw failure(409,'Enable and verify this channel before sending a real test message.');
  const alert=await Alert.create({owner:req.owner,type:'deliveryTest',mode:'live',traveller:user.name,reason:reasons.deliveryTest});
  const delivery=await Delivery.create({owner:req.owner,alert:alert.id,contact:contact.id,channel,status:'pending',
    recipient:channel==='email'?contact.email:contact.phone,preview:'TEST · '+reasons.deliveryTest});
  res.json({status:await sendDelivery(delivery)});
});
async function updateLocation(owner,id,payload){
  const input=gpsSchema.parse(payload);
  return perOwner(owner,async()=>{
    const j=await owned(Journey,id,owner);
    assertActive(j);
    const simulated=j.mode==='simulation';
    const now=Date.now();
    if(simulated){
      if(!input.simulationTime||input.simulationTime<=j.simulationTime||input.simulationTime-j.simulationTime>25)
        throw failure(422,'Simulation clock must advance by 1–25 seconds.');
    } else if(input.simulationTime!==undefined) throw failure(422,'A live journey requires live location updates.');
    const time=simulated?input.simulationTime*1000:input.timestamp??now;
    if(!simulated&&(time>now+5000||time<now-30_000)) throw failure(422,'GPS update is stale.');
    if(j.latest&&time<=j.latest.time) throw failure(422,'GPS update is out of order.');
    const point={lat:input.lat,lng:input.lng,accuracy:input.accuracy,speed:input.speed,heading:input.heading,
      time,observedAt:simulated?now:time};
    const {event,...result}=monitor(j,point,thresholds);
    j.set(result);
    if(!j.trusted||!result.poorAccuracy) j.latest=point;
    if(simulated) j.simulationTime=input.simulationTime;
    let prediction=null;
    if(result.stats){
      prediction=await ml.post('/predict',result.stats).then(r=>r.data).catch(()=>null);
      j.prediction=prediction;
    }
    await j.save();
    await Location.create({owner,journey:id,point});
    if(prediction) await Prediction.create({owner,journey:id,result:prediction});
    if(event) await createAlert(owner,j,event);
    if(!event&&prediction?.anomaly&&prediction.label==='suspicious'&&!j.warned&&!j.escalated&&!j.confirmed
      &&result.stats&&(result.stats.stopSeconds>=90||result.stats.deviation-result.stats.accuracy>=thresholds.minor)){
      const recent=await Alert.exists({journey:id,type:'movement',createdAt:{$gte:new Date(now-90_000)}});
      if(!recent) await createAlert(owner,j,'movement');
    }
    io.to(owner).emit('journey',j);
    return j;
  });
}
api.post('/journeys/:id/location',async(req,res)=>res.json(await updateLocation(req.owner,req.params.id,req.body)));
api.post('/journeys/:id/confirm',async(req,res)=>res.json(await perOwner(req.owner,async()=>{
  const j=await owned(Journey,req.params.id,req.owner);
  assertActive(j);
  if(!j.deviationSince) throw failure(409,'There is no significant detour to confirm.');
  j.confirmed=true;
  j.state='detour-confirmed';
  return j.save();
})));
api.post('/journeys/:id/finish',async(req,res)=>res.json(await perOwner(req.owner,async()=>{
  const {status}=z.object({status:z.enum(['ended','arrived'])}).parse(req.body);
  const j=await owned(Journey,req.params.id,req.owner);
  assertActive(j);
  j.status=status;j.state=status==='arrived'?'safe-arrival':'ended';j.endedAt=new Date();
  j.latest=undefined;j.trusted=undefined;
  await j.save();
  await Share.deleteMany({journey:j.id});
  io.to(req.owner).emit('journey',j);
  return j;
})));
api.post('/sos',async(req,res)=>res.json(await perOwner(req.owner,async()=>{
  const j=await Journey.findOne({owner:req.owner,status:'active'});
  const recent=await Alert.findOne({owner:req.owner,journey:j?.id??null,type:'sos',createdAt:{$gte:new Date(Date.now()-20_000)}});
  return recent||createAlert(req.owner,j,'sos');
})));
api.get('/alerts',async(req,res)=>{
  const alerts=await Alert.find({owner:req.owner}).sort('-createdAt').limit(60).lean();
  const deliveries=await Delivery.find({owner:req.owner,alert:{$in:alerts.map(a=>a._id)}}).lean();
  res.json(alerts.map(alert=>({...alert,deliveries:deliveries.filter(d=>String(d.alert)===String(alert._id))})));
});
api.post('/deliveries/:id/refresh',deliveryLimit,async(req,res)=>{
  const delivery=await Delivery.findOne({_id:req.params.id,owner:req.owner}).select('+providerId');
  if(!delivery) throw failure(404,'Delivery not found.');
  if(!smsReady||delivery.channel!=='sms'||!delivery.providerId) return res.json({status:delivery.status});
  const {data}=await axios.get(messageUrl+'/'+encodeURIComponent(delivery.providerId)+'.json',{auth:smsAuth,timeout:8000,maxRedirects:0})
    .catch(()=>{throw failure(502,'SMS delivery status is temporarily unavailable.');});
  delivery.status=data.status||delivery.status;
  await delivery.save();
  res.json({status:delivery.status});
});
api.patch('/alerts/:id',async(req,res)=>{
  const alert=await owned(Alert,req.params.id,req.owner);
  alert.acknowledged=true;
  res.json(await alert.save());
});
api.post('/journeys/:id/share',async(req,res)=>res.json(await perOwner(req.owner,async()=>{
  z.object({consent:z.literal(true)}).parse(req.body);
  const j=await owned(Journey,req.params.id,req.owner);
  assertActive(j);
  const code=token();
  const expiresAt=new Date(Date.now()+(Number(env.SHARE_HOURS)||12)*3600_000);
  await Share.deleteMany({journey:j.id});
  await Share.create({owner:req.owner,journey:j.id,hash:hash(code),expiresAt});
  return {code,expiresAt};
})));
api.delete('/journeys/:id/share',async(req,res)=>{
  await perOwner(req.owner,async()=>{await owned(Journey,req.params.id,req.owner);await Share.deleteMany({owner:req.owner,journey:req.params.id});});
  res.sendStatus(204);
});
for(const path of ['metrics','model-info']){
  api.get('/ml/'+path,async(req,res)=>{
    const result=await ml.get('/'+path).catch(()=>{throw failure(503,'Model service is unavailable.');});
    res.json(result.data);
  });
}
api.get('/predictions',async(req,res)=>res.json(await Prediction.find({owner:req.owner}).sort('-createdAt').limit(20)));
io.use((socket,next)=>{
  try {socket.owner=identity(socket.handshake.auth.token);next();}
  catch(error){next(error);}
});
io.on('connection',socket=>{
  socket.join(socket.owner);
  let previous=0;
  socket.on('location',async(data,ack)=>{
    if(typeof ack!=='function') return;
    const now=Date.now();
    if(now-previous<180) return ack({error:'Too many location updates.'});
    previous=now;
    try {
      identity(socket.handshake.auth.token);
      const id=z.string().regex(/^[a-f0-9]{24}$/i).parse(data?.journey);
      ack({journey:await updateLocation(socket.owner,id,data.point)});
    } catch(error){ack({error:message(error)});}
  });
});
function message(error){
  if(error instanceof z.ZodError) return error.issues.map(i=>i.path.join('.')+' '+i.message).join('; ');
  if(error.code===11000) return 'An account or active journey already exists.';
  if(error.name==='CastError') return 'Record not found.';
  return error.status?error.message:'Request failed. Try again.';
}
app.use((error,req,res,next)=>{
  if(res.headersSent) return next(error);
  const status=error.status||(error instanceof z.ZodError?422:error.code===11000?409:error.name==='CastError'?404:500);
  if(status===500) console.error('Request failure:',error.name);
  res.status(status).json({error:message(error)});
});
await mongoose.connect(env.MONGO_URI||'mongodb://127.0.0.1:27017/nightcommute',{serverSelectionTimeoutMS:5000});
await Promise.all([User,Contact,Journey,Location,Prediction,Alert,Share,Delivery].map(model=>model.init()));
const demoEmail='demo@nightcommute.test';
if(!await User.exists({email:demoEmail})){
  const demo=await User.create({name:'Demo Traveller',email:demoEmail,demo:true,passwordHash:await bcrypt.hash('NightCommuteDemo2026!',12)});
  await Contact.create({owner:demo.id,name:'Demo Contact',relationship:'Friend',phone:'+1 202 555 0101',
    email:'contact@example.test',primary:true,enabled:true,consent:false,preference:'both'});
}
server.listen(Number(env.PORT)||3001,'127.0.0.1',()=>console.log('NightCommute API ready'));

