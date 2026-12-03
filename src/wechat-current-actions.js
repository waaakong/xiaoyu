import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {WeChatNativeClient} from './wechat-native.js';
import {WeChatSocialClient} from './wechat-social.js';
import {WeChatVoiceClient} from './wechat-voice.js';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
export const CURRENT_ACTION_VERSION='4.2.0.53';
const coreSha='ac6b174d98ee1b69e95c99a7a39c3197c8c167b7c6d32f5b72c7a7659c104825';
const definitions={
 mentions:{directory:'mentions-candidate',dll:'XiaoyuWechatNative.dll',source:'current-mention-bridge.c',flags:['mentionValidated']},
 voice:{directory:'voice-candidate',dll:'XiaoyuWechatVoice.dll',source:'current-voice-bridge.c',flags:['voiceBubbleVerified']},
 social:{directory:'callback-v2/social-candidate',dll:'XiaoyuWechatSocial.dll',source:'current-social-bridge.c',flags:['quoteVerified','forwardVerified','pokeVerified','taskLifecycleVerified']}
};

// Reading a candidate/validation alone never authorizes daily use. The separate
// daily registration must explicitly bind the accepted hash and current account.
export function currentActionRegistration(root,kind){
 try{
  const def=definitions[kind];if(!def)return null;
  const base=path.join(root,'data/wechat-upgrade-research',CURRENT_ACTION_VERSION),daily=read(path.join(base,'daily-actions.json'));
  if(daily.enabled!==true||daily.version!==CURRENT_ACTION_VERSION||typeof daily.account!=='string'||!daily.account)return null;
  const build=path.join(base,def.directory);if(fs.realpathSync(build)!==path.resolve(build))return null;
  const manifest=read(path.join(build,'manifest.json')),validation=read(path.join(build,'validation.json')),dll=path.join(build,def.dll);
  if(daily.components?.[kind]!==manifest.dllSha256||manifest.version!==CURRENT_ACTION_VERSION||manifest.coreSha256!==coreSha||manifest.offlineTest!==false||manifest.sourceName!==def.source||validation.confirmed!==true||validation.clientConfirmed!==true||validation.version!==CURRENT_ACTION_VERSION||validation.coreSha256!==coreSha||validation.dllSha256!==manifest.dllSha256||!def.flags.every(k=>validation[k]===true)||hash(dll)!==manifest.dllSha256)return null;
  const sourceDirectory=path.join(root,'integrations/wechat',kind==='social'?'social-native':'native');
  if(hash(path.join(sourceDirectory,def.source))!==manifest.sourceSha256)return null;
  for(const [name,sha]of Object.entries(manifest.dependenciesSha256??{}))if(path.basename(name)!==name||hash(path.join(sourceDirectory,name))!==sha)return null;
  return {kind,build,manifest,validation,daily,dll};
 }catch{return null;}
}

export async function verifiedCurrentActionClient(root,kind,{pid,accountDirectory,version},{healthImpl}={}){
 if(version!==CURRENT_ACTION_VERSION)return null;
 const registered=currentActionRegistration(root,kind);if(!registered||!accountDirectory?.startsWith(registered.daily.account+'_'))return null;
 try{
  const session=read(path.join(registered.build,'daily-session.json'));
  if(session.pid!==pid||session.accountDirectory!==accountDirectory||session.version!==version||session.dllSha256!==registered.manifest.dllSha256||path.resolve(session.dllPath)!==path.resolve(registered.dll)||session.dailyEnabled!==true)return null;
  let client;
  if(kind==='mentions')client=new WeChatNativeClient(()=>({hookUrl:'http://127.0.0.1:'+session.port,hookToken:session.token}));
  else client=kind==='voice'?new WeChatVoiceClient(session):new WeChatSocialClient(session);
  const h=healthImpl?await healthImpl(session):kind==='mentions'?await client.verify({accountDirectory,version}):await client.health();
  if(h.version!==version||h.pid!==pid||h.accountDirectory!==accountDirectory||h.verified!==true||h.offlineTest===true)return null;
  const limit=Number(h.limit??h.submissionLimit),used=Number(h.submissions);
  if(!Number.isFinite(limit)||!Number.isFinite(used)||limit<=(kind==='social'?3:1)||used>=limit)return null;
  if(kind==='mentions'&&(h.integration!=='XiaoyuNative-1'||h.nativeMentionSend!==true||h.mediaMask!==16))return null;
  if(kind==='voice'&&h.integration!=='XiaoyuVoice-1'||kind==='social'&&(h.integration!=='XiaoyuSocial-1'||h.experimental!==false))return null;
  return client;
 }catch{return null;}
}

export async function ensureCurrentActions(backend,{root,pid,accountDirectory,version,execute,verify=verifiedCurrentActionClient}={}){
 if(version!==CURRENT_ACTION_VERSION)return {};
 const result={};
 for(const kind of Object.keys(definitions)){
  const entry=currentActionRegistration(root,kind);
  if(!entry){result[kind]='unavailable';continue;}
  const proof={pid,accountDirectory,version};
  try{
   if(!await verify(root,kind,proof)){
    const args=['-B',path.join(root,'scripts/load-wechat-42053-actions.py'),'--kind',kind,'--confirm-sha256',entry.manifest.dllSha256,'--enable-validated'];
    if(kind==='social')args.push('--revision','callback-v2');
    await execute(backend.paths().python,args,{cwd:root,windowsHide:true,timeout:45000,maxBuffer:32000});
   }
   result[kind]=await verify(root,kind,proof)?'ready':'failed';
  }catch(error){result[kind]='failed';backend.manager?.log?.('微信'+kind+'组件恢复失败：'+String(error.message).slice(0,160));}
 }
 return result;
}
