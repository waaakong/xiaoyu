import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import sharp from 'sharp';
import {runDetachedMoment,matchMomentControl} from '../src/wechat-moments-visual.js';

const fixtures=path.resolve('integrations/wechat/moments-visual-controls');
const fakeText='小鱼朋友圈自动发布验收';

async function rehearsal({publish=false,brokenReadback=false,denyGuard=false,brokenSubmit=false,changedFrame=false}={}){
  let state='timeline';
  const events=[];
  const pictures=new WeakMap();
  const toolbar=await sharp('test/fixtures/moments-camera-outline.png')
    .extract({left:46,top:0,width:110,height:40}).png().toBuffer();
  const block=await sharp({create:{width:16,height:16,channels:3,background:'#eeeeee'}}).png().toBuffer();
  const prepared=await sharp({create:{width:353,height:393,channels:3,background:'#00995f'}}).png().toBuffer();
  const driver={
    find:async()=>42,focus:async()=>events.push('focus'),size:async()=>({width:442,height:719}),
    async frame(_handle,box){
      let image;
      if(box.width===110)image=toolbar;
      else if(box.width===353)image=prepared;
      else image=Buffer.from(block);
      pictures.set(image,{...box,state});
      return {image,signature:'prepared-frame'};
    },
    async click(_handle,[x,y],right){
      events.push(`click:${x},${y}${right?' right':''}`);
      if(right){state='menu';return;}
      if(x===106&&y===80)state='editor';
      if(x===325&&y===425)state='audience';
      if(x===80&&y===303)state='privateSelected';
      if(x===160&&y===528)state='private';
      if(x===278&&y===511)state='discard';
      if(x===280&&y===386)state='timeline';
    },
    async type(_,text){events.push('type');assert.equal(text,fakeText);},
    async commit(_handle,rect,signature,point){
      events.push('submit');
      assert.equal(rect.height,393);
      assert.equal(signature,'prepared-frame');
      assert.deepEqual(point,[160,511]);
      if(brokenSubmit)throw Error('submit-ack-unknown');
      if(changedFrame)throw Object.assign(Error('editor-frame-changed'),{submissionAttempted:false});
    },
  };
  const args={
    req:{text:fakeText,media:[],privacy:'private',publish},
    driver,wait:async()=>{},
    async readText(image){
      const saved=pictures.get(image);
      if(saved?.width===86)return ['私 密'];
      if(saved?.width===39)return [state==='private'?'私 密':'公开'];
      return [brokenReadback?'内容不同':fakeText];
    },
    readThumbnail:async()=>true,
    readDiscard:async()=>({x:184,y:77}),
    async matchControl(role,image){
      const box=pictures.get(image);
      if(role==='cancel')return ['editor','private'].includes(box.state);
      if(role==='placeholder')return box.state==='editor';
      if(role==='menu')return box.state==='menu';
      return true;
    },
    async guard(){events.push('guard');if(denyGuard)throw Error('account-changed');},
  };
  return {args,events};
}

test('detached draft rehearsal reads back and discards without a submit action',async()=>{
  const f=await rehearsal();
  const result=await runDetachedMoment(f.args);
  assert.equal(result.canceled,true);
  assert.equal(result.submissionAttempted,false);
  assert.ok(f.events.includes('click:280,386'));
  assert.ok(!f.events.includes('guard')&&!f.events.includes('submit'));
});

test('only a verified account and bound editor frame can reach the single submission',async()=>{
  const f=await rehearsal({publish:true});
  const result=await runDetachedMoment(f.args);
  assert.equal(result.submissionAttempted,true);
  assert.equal(result.published,false);
  assert.deepEqual(f.events.slice(-2),['guard','submit']);
  const changed=await rehearsal({publish:true,denyGuard:true});
  await assert.rejects(runDetachedMoment(changed.args),err=>err.submissionAttempted===false&&/account-changed/.test(err.message));
  assert.ok(!changed.events.includes('submit'));
});

test('readback mismatch stops before submit and ambiguous submission stays non-retryable',async()=>{
  const wrong=await rehearsal({publish:true,brokenReadback:true});
  await assert.rejects(runDetachedMoment(wrong.args),err=>err.stage==='body'&&err.submissionAttempted===false);
  assert.ok(!wrong.events.includes('submit'));
  const uncertain=await rehearsal({publish:true,brokenSubmit:true});
  await assert.rejects(runDetachedMoment(uncertain.args),err=>err.submissionAttempted===true&&err.retryable===false);
  assert.equal(uncertain.events.filter(event=>event==='submit').length,1);
  assert.ok(!uncertain.events.includes('click:280,386'));
  const changed=await rehearsal({publish:true,changedFrame:true});
  await assert.rejects(runDetachedMoment(changed.args),err=>err.stage==='submitting'&&err.submissionAttempted===false);
  assert.ok(changed.events.includes('click:280,386'));
});

test('the approved publish matcher rejects cancel and the separate privacy confirmation',async()=>{
  const publish=path.join(fixtures,'publish.png');
  for(const other of ['cancel','save-choice','public']){
    const wrong=await sharp(path.join(fixtures,other+'.png')).resize(38,18,{fit:'fill'}).png().toBuffer();
    assert.equal(await matchMomentControl(wrong,publish),false,other);
  }
  assert.equal(await matchMomentControl(publish,publish),true);
});
