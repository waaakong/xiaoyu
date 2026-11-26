const {contextBridge,ipcRenderer}=require('electron');
const call=(action,data)=>ipcRenderer.invoke('vesper:service',action,data);
contextBridge.exposeInMainWorld('observatory',{open:()=>call('open'),quit:()=>call('quit'),panel:(kind,key)=>call('panel',{kind,key}),album:()=>call('album'),personas:()=>call('personas'),save:profile=>call('save',profile),stars:id=>call('stars',id),introVoiceState:id=>call('introVoiceState',{id}),readIntroVoice:(id,stage)=>call('readIntroVoice',{id,stage}),generateIntroVoice:(id,confirmCost)=>call('generateIntroVoice',{id,confirmCost})});
