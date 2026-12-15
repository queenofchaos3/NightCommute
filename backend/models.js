import mongoose from 'mongoose';
const {Schema,model}=mongoose;
const ref=(name,extra={})=>({type:Schema.Types.ObjectId,ref:name,required:true,...extra});
const make=(name,definition,indexes=[])=>{
  const schema=new Schema(definition,{timestamps:true});
  for(const [fields,options] of indexes) schema.index(fields,options);
  return model(name,schema);
};
export const User=make('User',{
  name:{type:String,required:true,maxlength:80},email:{type:String,required:true,unique:true,lowercase:true},
  passwordHash:{type:String,required:true,select:false},demo:{type:Boolean,default:false},
  role:{type:String,enum:['traveller','admin'],default:'traveller'}
});
const owner=ref('User',{index:true});
const journey=ref('Journey',{index:true});
export const Contact=make('Contact',{
  owner,name:{type:String,required:true},relationship:String,phone:String,email:String,primary:Boolean,
  preference:{type:String,enum:['email','sms','both']},enabled:Boolean,consent:{type:Boolean,default:false},
  verified:{type:Boolean,default:false},smsVerified:{type:Boolean,default:false},
  verifyHash:{type:String,select:false},verifyUntil:{type:Date,select:false},verifyAttempts:{type:Number,default:0,select:false}
});
export const Journey=make('Journey',{
  owner,origin:{type:String,required:true},destination:{type:String,required:true},
  route:{type:[[Number]],required:true},distance:Number,duration:Number,travelMode:String,
  mode:{type:String,enum:['live','simulation'],required:true},
  status:{type:String,enum:['active','arrived','ended'],default:'active'},state:{type:String,default:'active'},
  latest:Schema.Types.Mixed,trusted:Schema.Types.Mixed,stats:Schema.Types.Mixed,remaining:Number,travelled:Number,
  deviationSince:Number,confirmed:Boolean,warned:Boolean,escalated:Boolean,poorAccuracy:Boolean,
  prediction:Schema.Types.Mixed,endedAt:Date,simulationTime:{type:Number,default:0}
},[[{owner:1,status:1},{unique:true,partialFilterExpression:{status:'active'}}]]);
const retention=Math.max(1,Number(process.env.RETENTION_DAYS)||30)*86400;
export const Location=make('Location',{owner,journey,point:Schema.Types.Mixed},[
  [{createdAt:1},{expireAfterSeconds:retention}],[{journey:1,createdAt:-1},{}]
]);
export const Prediction=make('Prediction',{owner,journey,result:Schema.Types.Mixed},[[{createdAt:1},{expireAfterSeconds:retention}]]);
export const Alert=make('Alert',{
  owner,journey:ref('Journey',{required:false}),traveller:String,type:String,reason:String,
  point:Schema.Types.Mixed,destination:String,acknowledged:{type:Boolean,default:false},mode:String,mapLink:String
},[[{createdAt:1},{expireAfterSeconds:retention}]]);
export const Share=make('Share',{
  owner,journey,hash:{type:String,unique:true,required:true},expiresAt:Date
},[[{expiresAt:1},{expireAfterSeconds:0}]]);
export const Delivery=make('Delivery',{
  owner,alert:ref('Alert',{index:true}),contact:ref('Contact'),recipient:String,channel:String,status:String,preview:String,
  providerId:{type:String,select:false},checkedAt:{type:Date,select:false}
},[[{createdAt:1},{expireAfterSeconds:retention}]]);

