import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeTrains, sourceLabel, usable, displayPercent, cameraStats} from './telemetry.js';
const layout = {T:{train_id:'T',platform:1,coaches:[]}};
const observed = {coach_id:'GS1',occupancy_percentage:65,passenger_count:65, source:'camera',observed_at:123,telemetry_status:'fresh'};
test('13-coach backend data is accepted without hardcoding 22', () => {
  const coaches=Array.from({length:13}, (_,i)=>({...observed,coach_id:'GS'+(i+1)}));
  const r=mergeTrains(layout,[{train_id:'T',coaches}]);
  assert.equal(r.T.coaches.length,13);
  assert.equal(r.T.coaches[0].occupancy_percentage,65);
  assert.equal(r.T.platform,1);
});
test('seeded demo data unavailable in API view; explicit demo shows it',()=>{
  const c={...observed,source:'seeded_demo',observed_at:null,telemetry_status:'awaiting'};
  assert.equal(displayPercent(c,false,true),'—');
  assert.equal(displayPercent(c,true,false),'65%');
});
test('manual or synthetic observation is not counted as a camera',()=>{
  const t={T:{coaches:[{...observed,source:'synthetic'},{...observed,source:'manual'},observed]}};
  assert.equal(cameraStats(t,true).fresh,1);
  assert.match(sourceLabel(t.T.coaches[0]),/Synthetic test/);
});
test('stale camera and failed API never show fresh occupancy',()=>{
  assert.equal(usable({...observed,telemetry_status:'stale'},false,true),false);
  assert.equal(displayPercent(observed,false,false),'—');
  assert.equal(cameraStats({T:{coaches:[observed]}},false).fresh,0);
});
test('invalid telemetry fails closed',()=>{
  assert.throws(()=>mergeTrains(layout,[{train_id:'T',coaches:[{...observed,occupancy_percentage:1000}]}]));
  assert.throws(()=>mergeTrains(layout,[{train_id:'T',coaches:[observed,observed]}]));
});
