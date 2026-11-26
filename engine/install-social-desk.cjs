const fs=require('node:fs');
const path=require('node:path');

module.exports=function installSocialDesk(target) {
  function update(file,changes){
    const dest=path.join(target,file);
    let s=fs.readFileSync(dest,'utf8').replaceAll('\r\n','\n');
    for(const [from,to] of changes){
      if(!s.includes(from))throw Error('陪伴值班台接口已变化：'+file+' '+from.slice(0,60));
      s=s.replace(from,()=>to);
    }
    fs.writeFileSync(dest,s);
  }
  const proactive=path.join(target,'ui/proactive-ui.js');
  const source=fs.readFileSync(proactive,'utf8').replaceAll('\r\n','\n');
  const start=source.indexOf('  function render(state,social,scheduled)');
  if(start<0||!source.trimEnd().endsWith('  }\n}'))throw Error('找不到主动陪伴页面渲染入口');
  const append=fs.readFileSync(path.join(__dirname,'social-desk.js'),'utf8');
  update('ui/proactive-ui.js',[
    ["viewText,showPage,getCatalog})","viewText,showPage,getCatalog,openChat})"],
    ["QQ＋微信每天合计发送上限","全局每天主动发送上限"],
    ["function candidate(){const contacts=getCatalog().contacts.items.filter(c=>c.policy.enabled)","function candidate(scope){const contacts=getCatalog().contacts.items.filter(c=>c.policy.enabled&&c.scope===scope)"],
    ["function compose(){","function compose(supported){"],
    ["options:[['quote','原生引用回复'],['poke','拍一拍'],['forward','合并转发记录']],value:'quote'","options:supported,value:supported[0][0]"],
    [source.match(/^  const stamp=.*$/m)[0]+'\n',''],
    [source.match(/^  const panel=.*$/m)[0]+'\n',''],
    [source.slice(start),"  const render=createSocialDesk({section,node,button,scheduledPanel,api,edit,notice,viewText,getCatalog,reload:load,globalEditor,candidate,test,compose,labels,openChat});\n}\n\n"+append]
  ]);
  update('ui/scheduled-panel.js',[
    [",node('p','footnote','旧创建者白名单已取消，原聊天开关保留。成员只能管理自己的任务，本机可管理当前平台任务。')",",node('p','footnote','成员只能管理自己的任务，本机可管理当前平台任务。')"],
    ["chats.append(card);","card.dataset.chatScope=c.scope;chats.append(card);"],
    ["list.append(card);","card.dataset.taskScope=j.scope;list.append(card);"]
  ]);
  update('ui/app.js',[
    // The WeChat workbench removes the legacy connection controls after startup.
    ["$('wsUrl').value=", "if($('wsUrl'))$('wsUrl').value="],
    ["$('token').value=c.onebotToken", "if($('token'))$('token').value=c.onebotToken"],
    ["b.append(node('span','avatar',c.kind","b.dataset.scope=c.scope;b.append(node('span','avatar',c.kind"],
    ["installProactive({api,node,button,edit,notice,viewText,showPage,getCatalog:()=>catalog});",`async function openSocialChat(scope){
      if(!await showPage('chats'))return;
      const find=()=>$('contactList').querySelector('button[data-scope="'+CSS.escape(scope)+'"]');
      if(!find()){
        $('contactSearch').value='';$('contactFilter').value='all';
        $('contactFilter').dispatchEvent(new Event('change',{bubbles:true}));
      }
      const contact=find();
      if(contact)contact.click();
      else notice('聊天列表已变化，请重新选择。',true);
    }
    installProactive({api,node,button,edit,notice,viewText,showPage,getCatalog:()=>catalog,openChat:openSocialChat});`]
  ]);
  fs.appendFileSync(path.join(target,'ui/vesper-station.css'),'\n'+fs.readFileSync(path.join(__dirname,'social-desk.css'),'utf8'));
};
