const {test}=require('node:test');
const assert=require('node:assert/strict');
const {snap,insert,edit,validate}=require('../app/schedule.js');
const t=(from,to)=>({from,to});
const tasks=[t(0,13),t(14,27),t(30,40),t(50,55)];

test('snap to nearest boundary, preserve free space and consume gaps only as needed',()=>{
  assert.equal(snap(tasks,12),14);
  assert.equal(snap(tasks,16),14);
  assert.equal(snap(tasks,29),29);
  assert.deepEqual(insert(tasks,[t(14,20)],true),
    [t(0,13),t(14,20),t(21,34),t(35,45),t(50,55)]);
  assert.deepEqual(tasks,[t(0,13),t(14,27),t(30,40),t(50,55)]);
});
test('resize shifts successors, shrink preserves gaps',()=>{
  assert.deepEqual(edit(tasks,0,t(0,16),true),[t(0,16),t(17,30),t(31,41),t(50,55)]);
  assert.deepEqual(edit(tasks,1,t(14,24),true),[t(0,13),t(14,24),t(27,37),t(47,52)]);
});
test('parallel stages require magnet off, different initiatives can overlap',()=>{
  const parallel=insert(tasks,[t(1,8)],false);
  validate([{tasks:parallel}],false);
  assert.throws(()=>validate([{tasks:parallel}],true),/overlapping/);
  validate([{tasks},{tasks}],true);
  assert.throws(()=>validate([{tasks:[t(1,0)]}],false),/date range/);
});
