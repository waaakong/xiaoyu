import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {Store} from '../src/store.js';import {MomentsPublisher,matchPublishedMoment} from '../src/moments-publish.js';
const now=1794801600000,account='wxid_self',request={text:'今天很好',media:[],privacy:'private',publish:true};
const post={objectId:'123',ownerId:account,identityVerified:true,text:request.text,publishedAt:now,mediaCount:0},before={account,observedAt:now,posts:[]},after={account,observedAt:now+1000,posts:[post]};
function fixture(options={}){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xy-pub-')),store=new Store(':memory:'),runtime={store,manager:{dataDir:dir,config:{account}}};let calls=0,snapshots=0;const pub=new MomentsPublisher(runtime,{now:()=>now,publish:async()=>{calls++;return {submissionAttempted:true};},snapshot:async()=>snapshots++?after:before,...options});return {store,pub,runtime,get calls(){return calls;},close(){store.close();fs.rmSync(dir,{recursive:true,force:true});}};}
test('receipt excludes old identical posts, other accounts, missing media and ambiguous matches',()=>{assert.equal(matchPublishedMoment(before,after,request,{account,startedAt:now}).objectId,'123');for(const a of [{...after,account:'other'},{...after,posts:[{...post,ownerId:'other'}]},{...after,posts:[{...post,mediaCount:1}]},{...after,posts:[{...post,publishedAt:now-2000}]},{...after,posts:[post,{...post,objectId:'124'}]}])assert.equal(matchPublishedMoment(before,a,request,{account,startedAt:now}),null);assert.equal(matchPublishedMoment({...before,posts:[post]},after,request,{account,startedAt:now}),null);});
test('publish persists verified receipt and prevents duplicate while explicit same-content confirmation works',async()=>{const f=fixture();try{const r=await f.pub.execute(request);assert.equal(r.published,true);assert.equal(f.pub.row(r.id).status,'published');const duplicate=await f.pub.execute(request);assert.equal(duplicate.status,'duplicate');assert.equal(duplicate.canConfirmDuplicate,true);assert.equal(f.calls,1);await f.pub.execute({...request,confirmDuplicate:true});assert.equal(f.calls,2);}finally{f.close();}});
test('closed panel or published=true alone never proves success and unknown cannot be bypassed',async()=>{let calls=0;const f=fixture({snapshot:async()=>{throw Error('no reader');},publish:async()=>{calls++;return {published:true,submissionAttempted:true};}});try{const r=await f.pub.execute(request);assert.equal(r.status,'unknown');assert.equal(r.published,false);const retry=await f.pub.execute({...request,confirmDuplicate:true});assert.equal(retry.status,'duplicate');assert.equal(retry.canConfirmDuplicate,false);assert.equal(calls,1);}finally{f.close();}});
test('only explicit safe pre-submit errors retry preparation, never a timeout after click',async()=>{for(const safe of [true,false]){let calls=0;const f=fixture({publish:async()=>{calls++;const e=Error('lost');e.submissionAttempted=!safe;e.retryable=true;throw e;}});try{await assert.rejects(f.pub.execute(request),/lost/);assert.equal(calls,safe?2:1);assert.equal(f.pub.jobs()[0].status,safe?'not-submitted':'unknown');}finally{f.close();}}});
test('restart keeps unknown attempts and reconciliation only reads',async()=>{const f=fixture({snapshot:async()=>before,publish:async()=>{throw Error('timeout');}});try{await assert.rejects(f.pub.execute(request));const j=f.pub.jobs()[0];let reads=0;const p=new MomentsPublisher(f.runtime,{now:()=>now,snapshot:async()=>{reads++;return after;},publish:async()=>{throw Error('must not send');}});assert.equal((await p.reconcile(j.id)).status,'published');assert.equal(reads,1);}finally{f.close();}});
test('concurrent manual and planned publication share one lock',async()=>{let resolve;const f=fixture({publish:()=>new Promise(r=>resolve=r)});try{const a=f.pub.execute(request);while(!resolve)await new Promise(r=>setTimeout(r,1));await assert.rejects(f.pub.execute(request,{source:'plan'}),/正在进行/);resolve({submissionAttempted:true});await a;}finally{f.close();}});
test('an incompatible planned receipt channel prevents submission',async()=>{
 const f=fixture({requirePlanSnapshot:()=>true,snapshot:async()=>{throw Error('incompatible');}});
 try{
  await assert.rejects(f.pub.execute(request,{source:'plan'}),{submissionAttempted:false});
  assert.equal(f.calls,0);
 }finally{f.close();}
});
test('startup corrects the known preflight failure and preserves other unknown outcomes',async()=>{
 const f=fixture({publish:async()=>{throw Error('微信控件适配版本或实时账号证据无效');}});
 try{
  await assert.rejects(f.pub.execute(request));
  await assert.rejects(f.pub.execute({...request,text:'其他任务'}));
  const a=f.pub.jobs().find(row=>JSON.parse(f.pub.row(row.id).payload).text===request.text);
  const b=f.pub.jobs().find(row=>row.id!==a.id);
  f.store.db.prepare('UPDATE moments_publish_jobs SET result=? WHERE id=?').run(JSON.stringify({error:'timeout'}),b.id);
  new MomentsPublisher(f.runtime);
  assert.equal(f.pub.row(a.id).status,'not-submitted');
  assert.equal(f.pub.row(b.id).status,'unknown');
 }finally{f.close();}
});
test('media staged paths handle spaces and the original file stays unchanged',async()=>{const f=fixture({verify:async()=>({verified:true,objectId:'123'})});try{const file=path.join(f.runtime.manager.dataDir,'movie with spaces.mp4');fs.writeFileSync(file,'test video fixture');await f.pub.execute({...request,media:[file]});const row=f.pub.jobs()[0],payload=JSON.parse(f.pub.row(row.id).payload);assert.notEqual(payload.media[0],file);assert.equal(fs.readFileSync(payload.media[0],'utf8'),'test video fixture');assert.equal(fs.readFileSync(file,'utf8'),'test video fixture');}finally{f.close();}});
