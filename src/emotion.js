import {createHash} from 'node:crypto';
const clamp=(v,min=-1,max=1)=>Math.max(min,Math.min(max,v));
const styles=new Set(['subtle','explicit','off']);
const axisBase={calm:.5,interest:.2,worry:0,low:0,energy:.7,anger:.02,hurt:0};
const signature=s=>s.label+':'+Math.round(s.valence*5)+':'+Math.round(s.arousal*5);
const TEMPER=['生气','恼火','火大','烦死','气死','讨厌','不爽','过分','凭什么','别烦','够了'];
const HURT=['委屈','失望','受伤','心寒','被忽略','不在意'];
const candidateMs=120000;
const stimulusHalfLifeMs=120000;
const eventRetentionMs=7*86400000;
const correction=/^(?:我)?(?:不是那个意思|不是这个意思|不是在说你|你误会了|我开玩笑的|刚才开玩笑)[。！!\s]*$/u;
const ambiguousShort=/^(?:(?:你)?随便(?:吧)?|随你(?:吧)?|我(?:现在)?(?:有点|在)?忙(?:呢|了)?|算了(?:吧)?|呵呵)[。！!…\s]*$/u;
function decayStimulus(row,now){
  const factor=row?.updatedAt==null?0:.5**(Math.max(0,now-row.updatedAt)/stimulusHalfLifeMs);
  return {valence:(row?.valence??0)*factor,arousal:(row?.arousal??0)*factor};
}
export function emotionCue(text='',speech={}){
  const content=String(text).slice(0,4000).replace(/不(?:开心|高兴|喜欢)/gu,'难过').replace(/(?:不|没)(?:难过|生气|烦躁)/gu,'平静');
  const positive=['开心','高兴','好耶','太好了','哈哈','喜欢','谢谢','成功','棒'];
  const negative=['难过','伤心','烦死','生气','讨厌','崩溃','委屈','失望','失败','害怕'];
  const pos=positive.filter(w=>content.includes(w)).length,neg=negative.filter(w=>content.includes(w)).length;
  const angerHits=TEMPER.filter(w=>content.includes(w)).length,hurtHits=HURT.filter(w=>content.includes(w)).length;
  const ironic=/真(?:棒|好|厉害).{0,12}(?:又|还|崩|失败)|(?:呵呵|可真行)|笑死.{0,8}(?:气|烦)/u.test(content);
  const voice=String(speech?.emotion??'').toLowerCase(),voiceDelta=/happy|开心/.test(voice)?.18:/sad|angry|难过|生气/.test(voice)?-.18:0;
  const arousal=ironic?.05:Math.min(.35,Math.abs(pos-neg)*.08+(content.match(/[！!]/gu)?.length??0)*.025+Math.abs(voiceDelta)/2);
  return {valence:ironic?0:clamp((pos-neg)*.18+voiceDelta),arousal,anger:ironic?Math.min(.5,.18+angerHits*.12):Math.min(.6,angerHits*.16+(neg>pos&&neg>0?.05:0)),hurt:Math.min(.6,hurtHits*.18+(neg>pos&&neg>0?.04:0)),label:ironic?'语气不确定':pos>neg?'偏积极':neg>pos?'偏消极':voiceDelta>0?'语音偏积极':voiceDelta<0?'语音偏消极':'不明显',uncertain:ironic||!!pos&&!!neg};
}
export function emotionLabel(valence,arousal,axes={}){
  const anger=Number(axes.anger)||0,hurt=Number(axes.hurt)||0;
  if(anger>.45||anger>.22&&valence<-.1)return arousal>.6?'恼火':'有点恼火';
  if(axes.worry>.55)return '担心';
  if(hurt>.45||axes.low>.5)return '委屈';
  if(axes.energy<.28)return '累了';
  return valence>.3?(arousal>.55?'兴奋':'开心'):valence>.1?'平静偏愉':valence<-.4?(arousal>.55?'烦躁':'沮丧'):valence<-.12?'低落':'平静';
}
export function decayEmotion(row,now){const hours=Math.max(0,now-row.updatedAt)/3600000,factor=Math.pow(.85,hours);return {...row,valence:clamp(row.valence*factor),arousal:clamp(.2+(row.arousal-.2)*factor,0,1)};}
export class Emotion {
  constructor(store,{now=Date.now}={}){
    this.store=store;
    this.db=store.db;
    this.now=now;
    this.nextPruneAt=0;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS companion_emotions(scope TEXT,personaId TEXT,valence REAL,arousal REAL,updatedAt INTEGER,enabled INTEGER DEFAULT 1,expressionStyle TEXT DEFAULT 'subtle',lastCue TEXT DEFAULT '不明显',lastTurn TEXT DEFAULT '',PRIMARY KEY(scope,personaId));
      CREATE TABLE IF NOT EXISTS emotion_axes(scope TEXT,personaId TEXT,axes TEXT,updatedAt INTEGER,PRIMARY KEY(scope,personaId));
      CREATE TABLE IF NOT EXISTS emotion_history(id TEXT PRIMARY KEY,scope TEXT,personaId TEXT,source TEXT,sourceIds TEXT,confidence REAL,reason TEXT,beforeState TEXT,afterState TEXT,created INTEGER);
      CREATE TABLE IF NOT EXISTS emotion_stimulus(scope TEXT,personaId TEXT,valence REAL,arousal REAL,updatedAt INTEGER,PRIMARY KEY(scope,personaId));
      CREATE TABLE IF NOT EXISTS emotion_candidates(scope TEXT,personaId TEXT,actor TEXT,sourceId INTEGER,expires INTEGER,PRIMARY KEY(scope,personaId,actor));
      CREATE INDEX IF NOT EXISTS emotion_candidates_expiry ON emotion_candidates(expires);
      CREATE TABLE IF NOT EXISTS emotion_events(scope TEXT,personaId TEXT,eventId TEXT,expires INTEGER,PRIMARY KEY(scope,personaId,eventId));
      CREATE INDEX IF NOT EXISTS emotion_events_expiry ON emotion_events(expires);
    `);
  }
  read(scope,personaId){
    const now=this.now();
    const raw=this.db.prepare('SELECT * FROM companion_emotions WHERE scope=? AND personaId=?').get(scope,personaId)??{scope,personaId,valence:0,arousal:.2,updatedAt:now,enabled:1,expressionStyle:'subtle',lastCue:'不明显',lastTurn:''};
    const r=decayEmotion(raw,now);
    const row=this.db.prepare('SELECT * FROM emotion_axes WHERE scope=? AND personaId=?').get(scope,personaId);
    let saved={};try{saved=JSON.parse(row?.axes??'{}');}catch{}
    const factor=.5**(Math.max(0,now-(row?.updatedAt??now))/5400000);
    const axes=Object.fromEntries(Object.entries(axisBase).map(([key,base])=>[key,clamp(base+((saved[key]??base)-base)*factor,0,1)]));
    const stimulus=decayStimulus(this.db.prepare('SELECT valence,arousal,updatedAt FROM emotion_stimulus WHERE scope=? AND personaId=?').get(scope,personaId),now);
    const valence=clamp(r.valence+stimulus.valence);
    const arousal=clamp(r.arousal+stimulus.arousal,0,1);
    const candidates=this.db.prepare('SELECT sourceId FROM emotion_candidates WHERE scope=? AND personaId=? AND expires>?').all(scope,personaId,now);
    const candidateCount=candidates.filter(c=>c.sourceId==null||this.store.source(c.sourceId)&&!this.store.living.blocked(c.sourceId)).length;
    const lastCue=r.lastCue==='线索待观察'&&!candidateCount?'观察已结束':r.lastCue;
    return {...r,baseline:{valence:r.valence,arousal:r.arousal},stimulus,valence,arousal,axes,label:emotionLabel(valence,arousal,axes),enabled:!!r.enabled,candidateCount,lastCue};
  }
  list(){return this.db.prepare('SELECT scope,personaId FROM companion_emotions ORDER BY updatedAt DESC LIMIT 200').all().map(r=>this.read(r.scope,r.personaId));}
  write(r){
    this.db.prepare('INSERT INTO companion_emotions(scope,personaId,valence,arousal,updatedAt,enabled,expressionStyle,lastCue,lastTurn) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(scope,personaId) DO UPDATE SET valence=excluded.valence,arousal=excluded.arousal,updatedAt=excluded.updatedAt,enabled=excluded.enabled,expressionStyle=excluded.expressionStyle,lastCue=excluded.lastCue,lastTurn=excluded.lastTurn').run(r.scope,r.personaId,r.valence,r.arousal,r.updatedAt,+r.enabled,r.expressionStyle,r.lastCue,r.lastTurn);
    return this.read(r.scope,r.personaId);
  }
  observe(scope,personaId,text,{speech,turnId='',sourceId=null,source='user',variation=false,actor='',fragments=[]}={}){
    const r=this.read(scope,personaId);
    if(!r.enabled||source!=='user'||turnId&&turnId===r.lastTurn)return r;
    const now=this.now();
    this.db.exec('SAVEPOINT observe_emotion');
    try{
      const result=this.observeFresh(r,text,{speech,turnId,sourceId,variation,actor,fragments,now});
      this.db.exec('RELEASE observe_emotion');
      if(now>=this.nextPruneAt)this.nextPruneAt=now+3600000;
      return result;
    }catch(error){
      this.db.exec('ROLLBACK TO observe_emotion; RELEASE observe_emotion');
      throw error;
    }
  }
  observeFresh(r,text,{speech,turnId,sourceId,variation,actor,fragments,now}){
    const {scope,personaId}=r;
    if(now>=this.nextPruneAt){
      this.db.prepare('DELETE FROM emotion_events WHERE expires<=?').run(now);
      this.db.prepare('DELETE FROM emotion_candidates WHERE expires<=?').run(now);
    }
    const claim=this.db.prepare('INSERT OR IGNORE INTO emotion_events VALUES(?,?,?,?)');
    const fresh=fragments.filter(({eventId})=>!eventId||claim.run(scope,personaId,eventId,now+eventRetentionMs).changes);
    if(fragments.length&&!fresh.length)return r;
    if(!fragments.length&&turnId&&!claim.run(scope,personaId,'turn:'+turnId,now+eventRetentionMs).changes)return r;
    if(fragments.length)text=fresh.map(part=>part.text).join('\n');
    const sources=fragments.length?fresh.map(part=>part.sourceId).filter(Number.isSafeInteger):sourceId?[sourceId]:[];
    const trimmed=text.trim();
    if(!trimmed&&!speech)return r;
    const cue=emotionCue(text,speech);
    const before={...r,...r.baseline,updatedAt:now,lastTurn:turnId};
    const id=turnId||'cue:'+now;
    if(correction.test(trimmed)){
      const removed=this.db.prepare('DELETE FROM emotion_candidates WHERE scope=? AND personaId=? AND actor=? AND expires>?').run(scope,personaId,actor,now);
      const updated=this.write({...before,lastCue:'语气已澄清'});
      if(removed.changes)this.record(scope,personaId,id,'candidate',sources,1,'候选已由发言者澄清',r,updated);
      return updated;
    }
    if(cue.uncertain||ambiguousShort.test(trimmed)){
      this.db.prepare('INSERT OR REPLACE INTO emotion_candidates VALUES(?,?,?,?,?)').run(scope,personaId,actor,sources[0]??null,now+candidateMs);
      const updated=this.write({...before,lastCue:'线索待观察'});
      this.record(scope,personaId,id,'candidate',sources,.35,'线索含义不确定，仅观察',r,updated);
      return updated;
    }
    const drift=variation&&turnId?(parseInt(createHash('sha256').update(scope+'|'+personaId+'|'+turnId).digest('hex').slice(0,4),16)/65535-.5)*.04:0;
    const relief=/^(?:对不起|抱歉|我回来了|没事了|不用担心)[。！!\s]*$/u.test(trimmed);
    const stimulus={valence:clamp(r.stimulus.valence*(relief?.4:1)+cue.valence*.45,-.55,.55),arousal:clamp(r.stimulus.arousal*(relief?.4:1)+cue.arousal*.65,0,.45)};
    this.db.prepare('INSERT OR REPLACE INTO emotion_stimulus VALUES(?,?,?,?,?)').run(scope,personaId,stimulus.valence,stimulus.arousal,now);
    const axes={...r.axes,
      interest:clamp(r.axes.interest+(/好奇|想看|有意思|想了解/u.test(text)?.1:0),0,1),
      worry:clamp(r.axes.worry*(relief?.75:1)+(/担心|害怕|压力|受委屈/u.test(text)&&!relief?.12:0),0,1),
      low:clamp(r.axes.low+Math.max(0,-cue.valence)*.3,0,1),
      calm:clamp(r.axes.calm+cue.valence*.1,0,1),
      anger:clamp(r.axes.anger*(relief?.65:.88)+cue.anger*.55-(cue.valence>.2?.03:0),0,1),
      hurt:clamp(r.axes.hurt*.9+cue.hurt*.5,0,1),
      energy:clamp(r.axes.energy-(/累|困|疲惫|没力气|撑不住/u.test(text)?.05:0)+(/睡|休息|精神/u.test(text)?.02:0),0,1)};
    this.db.prepare('INSERT OR REPLACE INTO emotion_axes VALUES(?,?,?,?)').run(scope,personaId,JSON.stringify(axes),now);
    const result=this.write({...before,valence:clamp(r.baseline.valence*.9+cue.valence*.23+drift),arousal:clamp(r.baseline.arousal*.9+.02+cue.arousal*.18,0,1),lastCue:relief?'情绪缓和':cue.label});
    if(cue.valence||cue.arousal>.1||relief||drift)this.record(scope,personaId,id,'user',sources,drift&&!cue.valence&&!relief?.45:.8,result.lastCue,r,result);
    return result;
  }
  record(scope,personaId,id,source,sourceIds,confidence,reason,before,after){this.db.prepare('INSERT OR IGNORE INTO emotion_history VALUES(?,?,?,?,?,?,?,?,?,?)').run(scope+':'+personaId+':'+id,scope,personaId,source,JSON.stringify(sourceIds),confidence,String(reason).slice(0,80),JSON.stringify({valence:before.valence,arousal:before.arousal,axes:before.axes}),JSON.stringify({valence:after.valence,arousal:after.arousal,axes:after.axes}),this.now());this.db.exec('DELETE FROM emotion_history WHERE id NOT IN (SELECT id FROM emotion_history ORDER BY created DESC LIMIT 2000)');}
  review(scope,personaId,result,{eventId,sourceIds=[]}){const r=this.read(scope,personaId);if(!r.enabled)return r;for(const [key,min,max]of [['valence',-1,1],['arousal',0,1],['confidence',0,1]])if(typeof result[key]!=='number'||!Number.isFinite(result[key])||result[key]<min||result[key]>max)throw Error('情绪复核数值无效');if(typeof result.reason!=='string'||result.reason.length>100)throw Error('情绪理由无效');if(this.db.prepare('SELECT 1 FROM emotion_history WHERE id=?').get(scope+':'+personaId+':'+eventId))return r;const next=result.confidence>=.7?this.write({...r,valence:clamp(r.baseline.valence+clamp(result.valence-r.valence,-.2,.2)),arousal:clamp(r.baseline.arousal+clamp(result.arousal-r.arousal,-.2,.2),0,1),lastCue:'模型限额复核',updatedAt:this.now()}):r;this.record(scope,personaId,eventId,'review',sourceIds,result.confidence,result.reason,r,next);return next;}
  history(scope,personaId){return this.db.prepare('SELECT * FROM emotion_history WHERE scope=? AND personaId=? ORDER BY created DESC LIMIT 100').all(scope,personaId).filter(r=>{try{return JSON.parse(r.sourceIds).every(id=>this.store.source(id)&&!this.store.living.blocked(id));}catch{return false;}});}
  advertised(state){if(state.lastTurn)this.store.meta('emotion-shown:'+state.scope+':'+state.personaId,signature(state));}
  configure({scope,personaId,enabled,expressionStyle,reset=false}){if(enabled!==undefined&&typeof enabled!=='boolean'||expressionStyle!==undefined&&!styles.has(expressionStyle)||typeof reset!=='boolean')throw Error('情绪设置无效');if(reset||enabled===false){for(const table of ['emotion_stimulus','emotion_candidates'])this.db.prepare('DELETE FROM '+table+' WHERE scope=? AND personaId=?').run(scope,personaId);}if(reset){this.db.prepare('DELETE FROM emotion_axes WHERE scope=? AND personaId=?').run(scope,personaId);this.db.prepare('DELETE FROM meta WHERE key=?').run('emotion-shown:'+scope+':'+personaId);}const state=this.read(scope,personaId);return this.write({...state,...state.baseline,...(reset?{valence:0,arousal:.2,lastCue:'不明显',lastTurn:''}:{}),...(enabled===undefined?{}:{enabled}),...(expressionStyle===undefined?{}:{expressionStyle}),updatedAt:this.now()});}
  prompt(state){const heated=(state.axes?.anger??0)>.18||(state.axes?.hurt??0)>.3;if(!state.enabled||state.expressionStyle==='off'||state.expressionStyle==='subtle'&&Math.abs(state.valence)<.12&&!heated||state.lastTurn&&this.store.meta('emotion-shown:'+state.scope+':'+state.personaId)===signature(state))return '';return '\n角色当前心情：'+state.label+'。可以有脾气，但不人身攻击、不威胁、不迁怒无关人，不改变事实与权限。';}
  mood(state){if(!state.enabled||state.expressionStyle==='off')return null;const anger=state.axes?.anger??0,hurt=state.axes?.hurt??0,low=state.axes?.low??0,worry=state.axes?.worry??0,energy=state.axes?.energy??.7,valence=state.valence??0,arousal=state.arousal??.2;if(anger>.45||anger>.22&&valence<-.1)return arousal>.55?'angry':'annoyed';if(hurt>.45||low>.5)return 'hurt';if(worry>.55)return 'sad';if(energy<.28)return 'tired';if(valence>.35&&arousal>.55)return 'excited';if(valence>.12)return 'happy';if(valence<-.12)return 'sad';if(anger>.12)return 'annoyed';return null;}
}
