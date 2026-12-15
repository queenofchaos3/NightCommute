import 'dotenv/config';
import mongoose from 'mongoose';
import {User} from '../backend/models.js';
const email=process.argv[2]?.trim().toLowerCase();
if(!email) throw new Error('Provide the email address of an existing NightCommute account.');
await mongoose.connect(process.env.MONGO_URI||'mongodb://127.0.0.1:27017/nightcommute');
try {
  const result=await User.updateOne({email,demo:false},{$set:{role:'admin'}});
  if(!result.matchedCount) throw new Error('An existing non-demo account is required.');
  console.log('Administrator access granted. Sign in again to open the admin dashboard.');
} finally {
  await mongoose.disconnect();
}
