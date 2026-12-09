import test from 'node:test';
import assert from 'node:assert/strict';
import {comfortSandboxNotices as notices} from '../app/hugs-hold-comfort-notices.mjs';

test('test receipt and sample card only appear after verified sandbox payment',()=>{
  for(const stage of [null,'awaiting_payment','paid','shipped','__proto__']) assert.deepEqual(notices(stage),[]);
  assert.deepEqual(notices('sandbox_paid').map(x=>x.kind),['sender','recipient']);
  assert.equal(notices('sandbox_paid')[1].path,'/app/winter-hug.html');
});
test('shipping fixture does not imply real shipment or ask for live information',()=>{
  const out=notices('shipment_simulated');
  assert.equal(out.length,3);
  assert.equal(out[2].kind,'shipment');
  assert.match(out[2].body,/No parcel or real tracking/);
  assert.ok(out.every(x=>x.subject.startsWith('[TEST] ')&&x.path.startsWith('/')&&!x.path.startsWith('//')));
  assert.deepEqual(notices('delivery_simulated'),out);
});
