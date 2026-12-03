import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {currentActionRegistration,verifiedCurrentActionClient,ensureCurrentActions} from '../src/wechat-current-actions.js';
import {WeChatVoiceClient} from '../src/wechat-voice.js';
import {WeChatSocialClient,socialPacket} from '../src/wechat-social.js';
const hash=b=>createHash('sha256').update(b).digest('hex');
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'xy-current-actions-'));
 t.after(()=>{assert.equal(path.dirname(path.resolve(root)),path.resolve(os.tmpdir()));fs.rmSync(root,{recursive:true,force:true});});
 const base=path.join(root,'data/wechat-upgrade-research/4.2.0.53'),build=path.join(base,'voice-candidate'),source=path.join(root,'integrations/wechat/native');
 fs.mkdirSync(build,{recursive:true});fs.mkdirSync(source,{recursive:true});
 const write=(file,value)=>fs.writeFileSync(file,JSON.stringify(value));
 const dll=path.join(build,'XiaoyuWechatVoice.dll');fs.writeFileSync(dll,'mock-file-not-loadable');fs.writeFileSync(path.join(source,'current-voice-bridge.c'),'fixture source');
 const m={dllSha256:hash(fs.readFileSync(dll)),version:'4.2.0.53',coreSha256:'ac6b174d98ee1b69e95c99a7a39c3197c8c167b7c6d32f5b72c7a7659c104825',offlineTest:false,sourceName:'current-voice-bridge.c',sourceSha256:hash(Buffer.from('fixture source')),dependenciesSha256:{}};
 const v={confirmed:true,clientConfirmed:true,voiceBubbleVerified:true,version:m.version,coreSha256:m.coreSha256,dllSha256:m.dllSha256};
 const daily={enabled:true,version:m.version,account:'wxid_test',components:{voice:m.dllSha256}};
 const session={pid:4321,port:11361,token:'a'.repeat(64),version:m.version,accountDirectory:'wxid_test_17fa',dllSha256:m.dllSha256,dllPath:dll,dailyEnabled:true};
 write(path.join(build,'manifest.json'),m);write(path.join(build,'validation.json'),v);write(path.join(base,'daily-actions.json'),daily);write(path.join(build,'daily-session.json'),session);
 const proof={pid:4321,version:m.version,accountDirectory:session.accountDirectory};
 const health={integration:'XiaoyuVoice-1',pid:4321,accountDirectory:session.accountDirectory,version:m.version,verified:true,offlineTest:false,submissions:0,limit:100000};
 return {root,base,build,source,daily,session,proof,health,v,m,write};
}
test('current actions require daily authorization, matching accepted bytes and source',t=>{
 const f=fixture(t);assert.ok(currentActionRegistration(f.root,'voice'));
 f.write(path.join(f.base,'daily-actions.json'),{...f.daily,enabled:false});assert.equal(currentActionRegistration(f.root,'voice'),null);
 f.write(path.join(f.base,'daily-actions.json'),f.daily);f.write(path.join(f.build,'validation.json'),{...f.v,clientConfirmed:false});assert.equal(currentActionRegistration(f.root,'voice'),null);
 f.write(path.join(f.build,'validation.json'),f.v);fs.writeFileSync(path.join(f.source,'current-voice-bridge.c'),'changed');assert.equal(currentActionRegistration(f.root,'voice'),null);
});
test('current client refuses finite, exhausted, wrong PID/version/account sessions',async t=>{
 const f=fixture(t),verify=h=>verifiedCurrentActionClient(f.root,'voice',f.proof,{healthImpl:async()=>h});
 assert.ok(await verify(f.health));
 for(const patch of [{limit:1},{submissions:100000},{pid:999},{version:'4.2.0.13'},{accountDirectory:'other_17fa'},{offlineTest:true}])assert.equal(await verify({...f.health,...patch}),null);
 assert.equal(await verifiedCurrentActionClient(f.root,'voice',{...f.proof,version:'4.2.0.99'}),null);
});
test('automatic restore only executes explicitly registered accepted current components',async t=>{
 const f=fixture(t);let calls=0;const backend={paths:()=>({python:'fixture-python'})};
 const result=await ensureCurrentActions(backend,{root:f.root,...f.proof,verify:async()=>calls>0,execute:async(_python,args)=>{calls++;assert.ok(args.includes('--enable-validated'));assert.ok(args.includes(f.m.dllSha256));}});
 assert.equal(calls,1);assert.equal(result.voice,'ready');assert.equal(result.social,'unavailable');
 f.write(path.join(f.base,'daily-actions.json'),{...f.daily,enabled:false});
 await ensureCurrentActions(backend,{root:f.root,...f.proof,verify:async()=>false,execute:async()=>{throw Error('must not run');}});
 assert.deepEqual(await ensureCurrentActions(backend,{root:f.root,...f.proof,version:'4.2.0.13',execute:async()=>{throw Error('must not run');}}),{});
});
test('voice health binds inspected version and never accepts old health for current session',async()=>{
 const c=new WeChatVoiceClient({port:11361,token:'a'.repeat(64),pid:4321,accountDirectory:'wxid_test_17fa',version:'4.2.0.53'});
 c.request=async()=>({integration:'XiaoyuVoice-1',offlineTest:false,pid:4321,accountDirectory:'wxid_test_17fa',version:'4.2.0.13',verified:true});await assert.rejects(c.health());
});
test('current social reply requires completed and destroyed tasks before reporting delivery',async()=>{
 const id=randomUUID(),c=new WeChatSocialClient({port:11362,token:'a'.repeat(64),version:'4.2.0.53'});c.health=async()=>({});
 const packet=socialPacket({kind:1,peer:'filehelper',payload:'<appmsg><type>57</type></appmsg>',requestId:id});
 let response={id,state:'server-accepted',ret:0,serverId:'1234567890123456789'};c.request=async()=>response;
 await assert.rejects(c.submit(packet));response={...response,taskCompleted:true,taskDestroyed:true};assert.equal((await c.submit(packet)).message_id,response.serverId);
});
