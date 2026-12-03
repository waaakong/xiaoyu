import test from 'node:test';import assert from 'node:assert/strict';import {Store} from '../src/store.js';import {Emotion,emotionCue,decayEmotion} from '../src/emotion.js';
test('emotion cues handle negation and ambiguous sarcasm without treating them as facts',()=>{assert.ok(emotionCue('我不开心').valence<0);assert.equal(emotionCue('我不生气').valence,0);assert.equal(emotionCue('真棒啊又崩了').uncertain,true);assert.equal(emotionCue('真棒啊又崩了').valence,0);assert.ok(emotionCue('今天好耶太好了',{}).valence>0);});
test('time decay is repeatable and never compounds on read',()=>{const row={valence:.8,arousal:.9,updatedAt:1000};const a=decayEmotion(row,3601000),b=decayEmotion(row,3601000);assert.deepEqual(a,b);assert.ok(a.valence<row.valence);assert.ok(a.arousal<row.arousal);assert.equal(decayEmotion(row,0).valence,.8);});
test('instant stimulus fades separately and review preserves the slow baseline',t=>{
 const store=new Store(':memory:');t.after(()=>store.close());
 let now=1000;
 const emotion=new Emotion(store,{now:()=>now}),scope='qq:1:group:2';
 const start=emotion.observe(scope,'a','太好了，成功了！',{turnId:'one'});
 assert.ok(start.stimulus.valence>0);
 assert.ok(start.baseline.valence>0);
 now+=120000;
 const later=emotion.read(scope,'a');
 assert.equal(later.stimulus.valence,start.stimulus.valence/2);
 assert.ok(later.baseline.valence>start.baseline.valence*.95);
 const reviewed=emotion.review(scope,'a',{valence:later.valence,arousal:later.arousal,confidence:.9,reason:'核对'},{eventId:'check'});
 assert.equal(reviewed.valence,later.valence);
 assert.equal(reviewed.baseline.valence,later.baseline.valence);
});

test('candidates are scoped to the speaker, expire and never change expression by themselves',t=>{
 const store=new Store(':memory:');t.after(()=>store.close());
 let now=1000;
 const emotion=new Emotion(store,{now:()=>now}),scope='wechat:wxid_a:group:test';
 const options={actor:'sender-a',turnId:'a1',fragments:[{eventId:'message:1',text:'我在忙'}]};
 const a=emotion.observe(scope,'role','我在忙',options);
 assert.equal(a.candidateCount,1);
 assert.equal(a.valence,0);
 assert.equal(emotion.prompt(a),'');
 assert.equal(emotion.history(scope,'role')[0].source,'candidate');
 assert.equal(emotion.observe(scope,'role','不是这个意思',{actor:'sender-b',turnId:'b1'}).candidateCount,1);
 assert.equal(emotion.observe(scope,'role','不是这个意思',{actor:'sender-a',turnId:'a2'}).candidateCount,0);
 assert.equal(emotion.observe(scope,'role','我在忙',{...options,turnId:'new-turn'}).candidateCount,0);
 assert.equal(emotion.observe(scope,'role','随你吧',{actor:'sender-a',turnId:'a3'}).candidateCount,1);
 assert.equal(emotion.read(scope,'another-role').candidateCount,0);
 now+=120000;
 assert.equal(emotion.read(scope,'role').candidateCount,0);
});

test('a regrouped batch only scores the newly arrived fragment after reopening the emotion store',t=>{
 const store=new Store(':memory:');t.after(()=>store.close());
 const scope='qq:1:private:2',now=()=>1000;
 const emotion=new Emotion(store,{now});
 const first={eventId:'message:1',text:'太好了，成功了！'};
 const second={eventId:'message:2',text:'我不开心'};
 const original=emotion.observe(scope,'a',first.text,{turnId:'one',fragments:[first]});
 const reopened=new Emotion(store,{now});
 assert.deepEqual(reopened.read(scope,'a'),original);
 const updated=reopened.observe(scope,'a',first.text+'\n'+second.text,{turnId:'two',fragments:[first,second]});
 assert.ok(updated.stimulus.valence<original.stimulus.valence);
 assert.equal(updated.candidateCount,0);
 assert.deepEqual(reopened.observe(scope,'a','重复',{turnId:'three',fragments:[first,second]}),updated);
});
test('states isolate chat and persona, disabled/off modes and single-turn idempotence',()=>{
 const s=new Store(':memory:');let now=1000;const e=new Emotion(s,{now:()=>now});try{const scope='qq:1:private:2';const first=e.observe(scope,'a','太好了成功了好耶哈哈',{turnId:'turn1'});assert.ok(first.valence>0);assert.deepEqual(e.observe(scope,'a','太好了成功了好耶哈哈',{turnId:'turn1'}),first);assert.equal(e.read(scope,'b').valence,0);assert.equal(e.read('qq:1:private:3','a').valence,0);assert.equal(e.read('wechat:wxid_a:private:wxid_b','a').valence,0);
  e.configure({scope,personaId:'a',expressionStyle:'off'});assert.equal(e.prompt(e.read(scope,'a')),'');assert.equal(e.mood(e.read(scope,'a')),null);
  e.configure({scope,personaId:'a',enabled:false});const before=e.read(scope,'a');assert.deepEqual(e.observe(scope,'a','烦死了生气',{turnId:'turn2'}),before);
  e.configure({scope,personaId:'a',enabled:true,expressionStyle:'explicit',reset:true});assert.equal(e.read(scope,'a').label,'平静');assert.ok(e.prompt(e.read(scope,'a')).length<=65);
  assert.throws(()=>e.configure({scope,personaId:'a',expressionStyle:'arbitrary'}));now+=3600000;assert.ok(Number.isFinite(e.read(scope,'a').valence));
 }finally{s.close();}
});
