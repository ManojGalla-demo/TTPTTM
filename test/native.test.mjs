import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeServer,apiURL,inviteToken} from '../public/native.js';
const token='a'.repeat(64);
test('native sharing requires an explicitly configured HTTPS server',()=>{
  assert.equal(normalizeServer('https://expense.example.com/'),'https://expense.example.com');
  assert.equal(normalizeServer(''),'');
  for(const bad of ['http://expense.example.com','https://user:pass@expense.example.com','https://expense.example.com/path','https://expense.example.com/?q=1','https://expense.example.com/#hash','https://appassets.androidplatform.net']) assert.throws(()=>normalizeServer(bad));
  assert.throws(()=>apiURL('groups','',true));
  assert.equal(apiURL('groups','https://expense.example.com',true),'https://expense.example.com/api/groups');
  assert.equal(apiURL('health','',false),'./api/health');
  assert.throws(()=>apiURL('../bad','https://expense.example.com',true));
});
test('invite links cannot redirect native sync to an unconfigured host',()=>{
  assert.equal(inviteToken(`https://expense.example.com/#join=${token}`,'https://expense.example.com',true),token);
  assert.equal(inviteToken(token,'https://expense.example.com',true),token);
  assert.throws(()=>inviteToken(`https://other.example.com/#join=${token}`,'https://expense.example.com',true));
  assert.throws(()=>inviteToken(`https://expense.example.com/#join=${token}`,'',true));
  assert.throws(()=>inviteToken(`https://other.example.com/#join=${token}`,'https://expense.example.com',false));
});
