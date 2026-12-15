import test from 'node:test';
import assert from 'node:assert/strict';
import {monitor,routePosition} from '../backend/monitor.js';
import {sample} from '../backend/sample.js';
import {samplePoint} from '../frontend/src/simulation.js';
const limits={minor:100,significant:200,persistent:60};
test('route compares to the segment interior and reports remaining route distance',()=>{
  const result=routePosition([0.001,0.005],[[0,0],[0,0.01]]);
  assert.ok(Math.abs(result.deviation-111)<2);
  assert.ok(Math.abs(result.remaining-556)<2);
});
function ride(scenario,{confirm=false,accuracy}={}){
  const j={route:sample.route};
  const events=[];
  for(let time=5;time<=135;time+=5){
    const point=samplePoint(j.route,time,scenario);
    const result=monitor(j,{...point,accuracy:accuracy??point.accuracy,time:time*1000},limits);
    if(result.event) events.push(result.event);
    Object.assign(j,result);
    if(confirm&&j.state==='awaiting-confirmation')j.confirmed=true;
  }
  return {j,events};
}
test('normal journey and minor GPS fluctuations produce no deviation alert',()=>{
  for(const scenario of ['normal','noise']){
    const {j,events}=ride(scenario);
    assert.equal(j.state,'on-route');
    assert.deepEqual(events,[]);
  }
});
test('persistent deviation produces one warning and one escalation',()=>{
  assert.deepEqual(ride('persistent').events,['warning','escalation']);
});
test('traveller confirmation suppresses escalation for this detour',()=>{
  const {j,events}=ride('persistent',{confirm:true});
  assert.deepEqual(events,['warning']);
  assert.equal(j.state,'detour-confirmed');
});
test('poor accuracy cannot generate alerts or trusted fixes',()=>{
  const {j,events}=ride('persistent',{accuracy:110});
  assert.equal(j.poorAccuracy,true);
  assert.equal(j.trusted,undefined);
  assert.deepEqual(events,[]);
});
test('a long gap resets the persistence timer',()=>{
  const j={route:sample.route};
  const point=samplePoint(j.route,25,'persistent');
  Object.assign(j,monitor(j,{...point,time:25000},limits));
  const next=monitor(j,{...point,time:100000},limits);
  assert.equal(next.stats.deviationSeconds,0);
  assert.equal(next.event,undefined);
});
