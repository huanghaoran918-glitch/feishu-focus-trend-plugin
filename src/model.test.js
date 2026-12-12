import test from 'node:test';
import assert from 'node:assert/strict';
import {normalize,dateKey,shiftDate,buildSeries} from './model.js';
test('sum same day, skip bad dates, convert minutes to hours',()=>{
  const data=[[{text:'2026-11-30'},{value:28}],[{text:'2026-11-30'},{value:32}],[{text:'2026-11-29'},{value:90}],[{text:'bad'},{value:9}]];
  assert.deepEqual(normalize(data,60),[['2026-11-29',1.5],['2026-11-30',1]]);
});
test('parse date formats and reject invalid dates',()=>{
  assert.equal(dateKey('2026/6/4'),'2026-06-04');
  assert.equal(dateKey('2026-02-30'),null);
  assert.equal(shiftDate('2026-12-01',-1),'2026-11-30');
});
test('keep elapsed dates instead of collapsing missing days',()=>{
  const s=buildSeries([['2026-11-01',1],['2026-11-04',2]]);
  assert.equal(s[1][0]-s[0][0],3*86400000);
});
