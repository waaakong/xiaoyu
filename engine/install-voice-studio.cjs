const fs=require('node:fs');
const path=require('node:path');

module.exports=function installVoiceStudio({target,rewrite}) {
  const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
  const ui=read('voice-studio.js').replace("/* studio layout */ ''",()=>JSON.stringify(read('voice-studio.html')));
  fs.writeFileSync(path.join(target,'ui/breeze-voice-ui.js'),ui);
  fs.copyFileSync(path.join(__dirname,'voice-studio.css'),path.join(target,'ui/breeze-voice.css'));
  const gui='src/gui.js';
  // A new WeChat space shares the host's protected key, whose directory may not exist yet.
  rewrite('src/voice-secret.js',"import fs from 'node:fs';","import fs from 'node:fs';\nimport path from 'node:path';");
  rewrite('src/voice-secret.js',"const protectedValue=this.transform(value,true),tmp=", "fs.mkdirSync(path.dirname(this.file),{recursive:true});const protectedValue=this.transform(value,true),tmp=");
  rewrite(gui,'...runtime.voice.state(),transports:', '...runtime.voice.state(),canEdit:!!hostRuntime.wechat.config.account,transports:');
  rewrite(gui,"else if(route==='/api/voice/save')",`else if(route==='/api/voice/binding'){
          if(typeof body.personaId!=='string'||!runtime.store.persona(body.personaId))throw Error('请选择有效人格');
          const bindings=runtime.voice.config().bindings;
          if(body.binding===null)delete bindings[body.personaId];else bindings[body.personaId]=body.binding;
          json(200,runtime.voice.save({bindings}));
        }
        else if(route==='/api/voice/preview-cancel'){
          json(200,runtime.voice.activeScope?.startsWith('preview:wechat')?runtime.voice.cancel():{cancelled:false});
        }
        else if(route==='/api/voice/save')`);
  rewrite(gui,"else if(route==='/api/voice/preview'){","else if(route==='/api/voice/preview'||route==='/api/vesper/intro-voice'){");
  rewrite('src/breeze-voice.js','this.busy=true;this.active=new AbortController();','this.busy=true;this.activeScope=scope;this.active=new AbortController();');
  rewrite('src/breeze-voice.js','finally{this.busy=false;this.active=null;}','finally{this.busy=false;this.activeScope=null;this.active=null;}');
};
