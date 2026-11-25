const fs = require('node:fs/promises');
const path = require('node:path');
const {randomUUID} = require('node:crypto');

const lines = new Map([
  ['default', ['权限已开放。','欢迎回到月蚀观测台。']],
  ['campus', ['权限已开放。','欢迎回来，今天的手记也在这里。']]
]);

// Breeze returns 24 kHz mono PCM. New takes mark the sentence boundary with
// a standard WAV cue point, so both cues and a continuous preview share one file.
function unpack(wav) {
  let audio, cue, valid = false;
  for (let i=12; i+8<=wav.length;) {
    const tag=wav.toString('ascii',i,i+4), size=wav.readUInt32LE(i+4), at=i+8;
    if (at+size>wav.length) throw Error('缓存音频不完整');
    if (tag==='fmt ' && size>=16) valid=wav.readUInt16LE(at)===1 && wav.readUInt16LE(at+2)===1 && wav.readUInt32LE(at+4)===24000 && wav.readUInt16LE(at+14)===16;
    if (tag==='data') audio=wav.subarray(at,at+size);
    if (tag==='cue ' && size>=28 && wav.readUInt32LE(at)===1 && wav.toString('ascii',at+12,at+16)==='data') cue=wav.readUInt32LE(at+24);
    i=at+size+(size%2);
  }
  if (!valid || !audio?.length || audio.length%2 || audio.length>6000000 || wav.toString('ascii',0,4)!=='RIFF' || wav.toString('ascii',8,12)!=='WAVE') throw Error('缓存音频格式无效');
  return {audio,cue};
}
function pack(audio, cue) {
  const header=Buffer.alloc(44);
  header.write('RIFF');header.write('WAVEfmt ',8);header.writeUInt32LE(16,16);
  header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);header.writeUInt32LE(24000,24);
  header.writeUInt32LE(48000,28);header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);
  header.write('data',36);header.writeUInt32LE(audio.length,40);
  const marker=Buffer.alloc(cue===undefined?0:36);
  if (marker.length) {
    marker.write('cue ');marker.writeUInt32LE(28,4);marker.writeUInt32LE(1,8);marker.writeUInt32LE(1,12);
    marker.writeUInt32LE(cue,16);marker.write('data',20);marker.writeUInt32LE(cue,32);
  }
  header.writeUInt32LE(36+audio.length+marker.length,4);
  return Buffer.concat([header,audio,marker]);
}
function legacyBoundary(audio,id) {
  const block=240, rms=[];
  for(let i=0;i<audio.length;i+=block*2) {
    const end=Math.min(i+block*2,audio.length);
    let sum=0;for(let k=i;k<end;k+=2)sum+=audio.readInt16LE(k)**2;
    rms.push(Math.sqrt(sum/((end-i)/2)));
  }
  const limit=Math.max(24,Math.max(...rms)*.025);
  const first=rms.findIndex(v=>v>limit),last=rms.findLastIndex(v=>v>limit);
  if(last<=first)return null;
  const length=last-first+1, expected=id==='campus'?.32:.41;
  let best=null,score=0;
  for(let start=first;start<=last;) {
    if(rms[start]>limit){start++;continue;}
    let end=start+1;
    while(end<=last && rms[end]<=limit)end++;
    const mid=(start+end)/2,part=(mid-first)/length;
    if(end-start>=5 && part>.13 && part<.67) {
      const weight=Math.min(end-start,60)/(1+8*Math.abs(part-expected));
      if(weight>score){
        const pad=Math.min(5,Math.floor((end-start)/2));
        best={grantedEnd:(start+pad)*block,welcomeStart:(end-pad)*block};score=weight;
      }
    }
    start=end;
  }
  return best;
}
function voiceClip(wav,stage,id) {
  if(stage==='preview')return wav;
  const {audio,cue}=unpack(wav);
  const boundary=cue>0 && cue*2<audio.length ? {grantedEnd:cue,welcomeStart:cue} : legacyBoundary(audio,id);
  if(!boundary)return null;
  return pack(stage==='granted'?audio.subarray(0,boundary.grantedEnd*2):audio.subarray(boundary.welcomeStart*2));
}
function createIntroVoice(directory, synthesize) {
  const pending = new Map();
  return async function introVoice(action, data) {
    const id = data?.id;
    if (!lines.has(id)) throw Error('请选择有效人格');
    const file = path.join(directory, id + '.wav');
    const phrases=lines.get(id), text=phrases.join('');
    if (action === 'introVoiceState' || action === 'readIntroVoice') {
      try {
        if (action === 'readIntroVoice') {
          const stage=data.stage ?? 'preview';
          if (!['preview','granted','welcome'].includes(stage)) throw Error('未知播报阶段');
          return voiceClip(await fs.readFile(file),stage,id);
        }
        return {text, cached:(await fs.stat(file)).isFile()};
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        return action === 'readIntroVoice' ? null : {text, cached:false};
      }
    }
    if (action !== 'generateIntroVoice' || data.confirmCost !== true) throw Error('请先确认本次语音合成的额度消耗');
    if (pending.has(id)) return pending.get(id);
    const generate = async () => {
      await fs.mkdir(directory, {recursive:true});
      const takes=[];
      for (const phrase of phrases) {
        const result=await synthesize({personaId:id,text:phrase,confirmCost:true});
        takes.push(unpack(Buffer.from(result.base64,'base64')).audio);
      }
      const wav=pack(Buffer.concat([takes[0],Buffer.alloc(7200),takes[1]]),(takes[0].length+7200)/2);
      const temp = file + '.' + randomUUID() + '.tmp';
      try {
        await fs.writeFile(temp, wav, {flag:'wx', mode:0o600});
        await fs.rename(temp, file);
      } finally { await fs.rm(temp, {force:true}); }
      return {text, cached:true};
    };
    pending.set(id, generate());
    try { return await pending.get(id); } finally { pending.delete(id); }
  };
}
module.exports = {createIntroVoice};
