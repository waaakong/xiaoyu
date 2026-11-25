// Compact page definitions: key, title, tab, example rows, fields, action, note, presentation.
const deskSections = [
  ["观测与通讯", "连接、授权与运行记录", [
    ["overview","工作台总览","当前观测","","数据空间=QQ|微信","查看运行摘要","收到授权的会话可单独指定人格和引擎。","ledger"],
    ["chats","聊天与授权","会话授权","","会话=暂无会话；自动回复=仅提及时|允许|关闭；绑定人格=原版|校园版；引擎覆盖=继承平台|Codex|DSH","预览授权范围","QQ 与微信分别保留会话范围。","roster"],
    ["chats","聊天与授权","联系人与权限","","名单=全部|好友|群聊|已授权；联系人名称:；操作=同步预览|手动添加预览|撤回授权预览","预览名单变更","只在当前预览面板中展示所选动作。"],
    ["chats","聊天与授权","对话预览","","会话=暂无会话；输入~","预览对话","仅呈现本轮对话的排版。","chat"],
    ["chats","聊天与授权","回复与媒体","","回复节奏=日常|即时；群聊定向提醒=按需|关闭；可用媒体=图片与表情|语音|仅文字；记忆范围=本聊天|显式共享","预览回复策略","本地策略仅用于所选会话。"],
    ["integrations","QQ 接入","协议链路","","协议端=SnowLuma|NapCat；启动策略=手动|随工作台","预览接入步骤","协议端 → 账号 → 消息网关 → 会话授权。","flow"],
    ["integrations","QQ 接入","服务与记录","","协议端=SnowLuma|NapCat；操作=统一启动|停止托管服务|连接诊断|版本记录","预览服务状态","显示协议端、网关、账号和本机引擎的状态位。","flow"],
    ["wechatConnection","微信接入","通道核验","","核验范围=完整链路|只读通道|媒体通道","预览核验清单","分别展示文本、图片和语音通道的核验位置。","flow"],
    ["wechatConnection","微信接入","账号与媒体","","检查项=账号身份|可用联系人|文字读取|图片与语音|朋友圈能力","查看能力面板","逐项标注未核验的通道。"],
    ["engines","引擎与额度","引擎选择","","平台=QQ|微信；引擎=Codex|DSH","预览路由","聊天覆盖优先于平台默认值。"],
    ["engines","引擎与额度","额度与预警","","预警阈值=20%|10%|5%；提供方=Codex|DSH","预览额度提醒","低于所选阈值时显示预警样式。"],
    ["models","模型目录","能力对照","","目录=Codex|DSH；模型=暂无模型","预览模型选择","此处列出演示能力与所选模型。"],
    ["usage","运行与用量","请求记录","","平台=全部|QQ|微信；范围=今日|近七天；环节=全部|生成|投递","预览统计范围","按所选范围查看用量与投递字段。","timeline"]
  ]],
  ["星图与档案", "记忆、来源与人格成长", [
    ["starMap","记忆星图","旋转天球","","","打开记忆天球","","home"],
    ["memories","记忆库","记忆索引","","","打开记忆手记","","memory"],
    ["cognition","记忆总览","记忆构成","","范围=当前人格|当前会话","预览整理摘要","设定、经历、约定与知识在各自的目录中归档。"],
    ["cognition","记忆总览","记忆整理","","任务=历史整理|暂停|恢复；范围=当前聊天|指定日期","预览整理任务","查看历史整理的处理顺序与状态。","flow"],
    ["people","人物记忆","人物卡片","","人物=暂无人物；查看=关系摘要|来源证据","展开人物卡","来源卡同时列出人格和会话归属。","roster"],
    ["notebook","角色笔记","手记草稿","","标题:；正文~；类型=笔记|未来约定|旧版日记","预览笔记","草稿归属当前人格与本地会话。","compose"],
    ["diary","角色日记","日记与版本","","日期:；正文~；查看=正文|来源与版本","预览日记页","日记按日期、人格与聊天归档。","compose"],
    ["knowledge","知识与关系","关系摘录","","主题=暂无主题；关系=引用|相关|补充","预览关系","显示所选知识条目与关联类型。"],
    ["continuity","跨聊共享","续聊范围","","来源=暂无会话；目标=暂无会话；共享条目:","预览目标上下文","只包含指定条目的演示摘要。","flow"],
    ["learning","学习与审核","成长候选","","候选项=暂无候选；审核决定=批准|拒绝|保留草稿","预览审核结果","候选记录与已生效版本分开展示。"],
    ["learning","学习与审核","档案证据","","类型=本人原话|归纳候选；决定=保留|忘记|查看版本","预览证据卡","来源、权限与修订版本一并展示。"],
    ["learning","学习与审核","人格版本","","版本=暂无版本；查看=差异|恢复预览","查看版本摘要","版本变更仅在预览面板中呈现。"],
    ["recall","记忆检索调试","召回诊断","","原问题:；匹配范围=标题与正文|仅标题","检索示例记忆","","search"],
    ["recall","记忆检索调试","档案与语义","","语义引擎=内置离线|本机服务；查看=索引状态|历史任务|候选证据","预览诊断","按归属和来源显示筛选环节。","flow"],
    ["personas","人格与角色","双人格编辑","","","打开人格手记","","edit"]
  ]],
  ["陪伴与生活", "主动互动、作息与内容草稿", [
    ["proactive","主动陪伴","触发与免打扰","","聊天=暂无会话；静默时间=30 分钟|60 分钟；每日上限=1 次|3 次；候选文本~","预览陪伴候选","候选由本地文本填入。","compose"],
    ["proactive","主动陪伴","社交动作","","动作=引用回复|拍一拍|合并转发；目标=暂无会话","预览动作卡","动作卡展示来源、目标与动作类型。"],
    ["scheduled","定时任务","提醒计划","","任务:；时间:；重复=每天|仅一次|每周六；对象=暂无对象","预览计划","本地时间表按北京时间展示。","timeline"],
    ["scheduled","定时任务","任务管理","","任务=暂无任务；动作=暂停|恢复|取消|查看历史","查看计划状态","展示下次触发和历史执行位置。"],
    ["companion","状态与情绪","情绪与事件","","情绪线索=感知|暂停；表达=细腻|明显|只记录","查看情绪摘要","时间线为虚构事件。","timeline"],
    ["companion","状态与情绪","自我状态","","反思方式=手动|关闭；候选决定=保留|批准|拒绝","预览反思审核","候选反思须审核后才进入角色档案。"],
    ["life","生活节律","作息与预算","","活跃开始:；活跃结束:；每日行为上限=3 次|6 次|12 次","预览一日安排","按角色作息展示未来时间线。","timeline"],
    ["video","视频浏览","观察记录","","平台=B站|抖音；主题:；观察方式=字幕|采样画面|本地音轨识别","预览观察记录","观察摘要区分字幕、采样画面与未观察部分。"],
    ["video","视频浏览","分享与限额","","目标=仅本地；正文~","预览分享草稿","内容来自本地观察记录。","compose"],
    ["qzone","QQ 空间","图文与视频","","形式=图文|视频；正文~；附件=无附件","预览空间动态","草稿署名使用当前人格。","compose"],
    ["qzone","QQ 空间","动态互动","","操作=点赞|取消赞|评论|回复评论|删除本人动态；留言:","预览互动","显示目标动态与操作摘要。"],
    ["moments","微信朋友圈","发布与草稿","","内容形式=文字|图片|视频；可见范围=好友可见|仅自己；正文~","预览朋友圈","发布页仅呈现草稿效果。","compose"],
    ["moments","微信朋友圈","评论与任务","","动作=查看详情|评论|回复|查看同步记录；留言:","预览互动详情","草稿、评论与任务记录可分别审阅。"]
  ]],
  ["素材与能力", "图片、语音、联网与插件", [
    ["assets","图片与表情","图库与图包","","图库=伊蕾希娅表情册；入口=本地图集|上游市场|导入预览；发送方式=按聊天选择|仅表情","预览素材卡","图包支持按人格和聊天选择。","gallery"],
    ["assets","图片与表情","导入与市场","","来源=单张图片|ZIP 图包|扫描目录|上游市场；图包=dsh-meme|Twemoji 40语义|37情绪扩展；目标库:","预览导入清单","列出素材去向与语义分类。","gallery"],
    ["assets","图片与表情","表情学习","","收藏策略=手动|自主；每日上限=3 张|10 张；范围=来源聊天|显式共享","预览收藏策略","理解记录显示含义、适用情境与来源。"],
    ["voice","语音与音色","Breeze 输出","","音色=暂无音色；表达模板=平静|轻快|轻声；台词:","预览语音卡","显示音色和台词的试听位置。"],
    ["voice","语音与音色","人格音色绑定","","绑定音色=暂无音色；情绪=平静|愉快|轻声；输出=按需语音|仅文字","预览绑定结果","展示当前人格的音色和输出方式。"],
    ["voice","语音与音色","SenseVoice 识别","","片段=暂无片段；语言=自动|中文","查看转写示例","显示预置片段的转写位置。"],
    ["web","联网搜索","搜索与网页","","公开问题:；引擎=继承平台|Codex|DSH","预览搜索记录","展示查询词、引擎与来源栏。"],
    ["plugins","插件管理","AstrBot 插件","","插件=暂无插件；授权范围=仅本聊天|停用；模式=命令模式|增强模式","预览授权","演示插件主机、网关和按聊天授权的关系。"],
    ["plugins","插件管理","安装与兼容","","项目=环境准备|安装预览|兼容验收|卸载预览","预览处理步骤","清单展示依赖、入口与兼容记录。","flow"]
  ]],
  ["工作台管理", "初始配置、外观与数据维护", [
    ["dependencies","环境与依赖","组件检查","","组件=全部组件|语音环境|QQ 通道；下载源=默认源|备用源","预览检查单","日志面板展示待准备的组件。","flow"],
    ["setup","首次配置","连接向导","","引擎=Codex|DSH；通道=QQ|微信；授权=稍后选择","预览向导摘要","生成首次启动时的配置摘要。","flow"],
    ["maintenance","备份与维护","数据维护","","平台=QQ|微信；操作=备份|恢复|清理缓存；快照=暂无快照","预览影响范围","清单列出受影响的数据类型与范围。"],
    ["maintenance","备份与维护","备份记录","","范围=档案与笔记|图片索引|运行日志；查看=备份内容|还原清单|整理统计","查看快照摘要","快照不含真实文件或账号信息。"],
    ["settings","设置","全局默认值","","默认引擎=Codex|DSH；回复频率=日常|即时；授权策略=逐聊天|默认关闭","预览设置摘要","显示默认项在新聊天中的样式。"],
    ["settings","设置","连接参数","","消息通道=QQ|微信；端口:；回复超时:；默认人格=原版|校园版","预览参数清单","显示将应用到本地数据空间的配置。"],
    ["settings","设置","唤醒与上下文","","唤醒昵称:；匹配位置=消息开头|任意位置；近期消息=12 条|24 条；图片理解=允许|关闭；历史摘要=按需|关闭","预览对话默认值","在聊天内单独设置时可覆盖默认项。"],
    ["settings","设置","外观与显示","","主题=夜色|晨光；特效=常规|低特效|减少动态；磨砂=清透|柔雾","预览外观样片","下方样片展示所选主题与玻璃质感。","appearance"]
  ]]
];
const deskState={group:0,id:'overview',sheet:0,query:'',forms:new Map(),results:new Map()};
function deskButton(text,action,cls){
 const b=el('button',text,cls);b.type='button';b.onclick=action;return b;
}
function deskItems(){
 return deskSections.flatMap(([group,,rows],g)=>rows.filter((row,i)=>rows.findIndex(r=>r[0]===row[0])===i).map(row=>({group,g,id:row[0],title:row[1]})));
}
function openDeskItem(item){
 Object.assign(deskState,{group:item.g,id:item.id,sheet:0,query:''});renderWorkbench();
}
function previewFields(encoded){
 if(!encoded)return [];
 return encoded.split('；').map(spec=>{
   const [,name,kind,body]=spec.match(/^([^=:~]+)([=:~])(.*)$/);
   return {name,kind,options:kind==='='?body.split('|'):[],value:body.split('|')[0]};
 });
}
function renderWorkbench(){
 const desk=$('#desk'),state=deskState,items=deskItems(),[section,subtitle,definitions]=deskSections[state.group];
 const sheets=definitions.filter(r=>r[0]===state.id);
 const [id,title,tab,entries,encoded,action,note,mode='ledger']=sheets[state.sheet];
 const key=[who,id,state.sheet].join('/'),fields=previewFields(encoded);
 const values=state.forms.get(key)||Object.fromEntries(fields.map(f=>[f.name,f.value]));
 state.forms.set(key,values);desk.replaceChildren();
 const mast=el('div',null,'desk-mast'),heading=el('div');
 heading.append(el('span',variants[who]+'伊蕾希娅 · '+titles[who],'desk-edition'),el('h1','观测工作台'));
 const search=el('input');search.type='search';search.placeholder='搜索功能，如音色、定时任务';search.setAttribute('aria-label','搜索功能');search.value=state.query;
 const finder=el('div',null,'desk-finder'),matches=el('div',null,'finder-matches');
 function find(){
   const q=search.value.trim();state.query=q;matches.replaceChildren();matches.hidden=!q;if(!q)return;
   for(const item of items.filter(it=>deskSections[it.g][2].some(r=>r[0]===it.id&&r.slice(1,7).join(' ').includes(q)))){
     matches.append(deskButton(item.title+'　·　'+item.group,()=>openDeskItem(item)));
   }
   if(!matches.children.length)matches.append(el('p','没有匹配的功能'));
 }
 search.oninput=find;search.onkeydown=e=>{if(e.key==='Escape'){search.value='';find()}else if(e.key==='Enter')matches.querySelector('button')?.click()};finder.append(search,matches);find();
 finder.addEventListener('focusout',event=>{if(!finder.contains(event.relatedTarget))matches.hidden=true});
 search.onfocus=find;heading.append(finder);mast.append(heading);
 const groups=el('div',null,'desk-groups');groups.setAttribute('aria-label','功能分区');
 deskSections.forEach(([name,,rows],g)=>{const b=deskButton(name,()=>openDeskItem({g,id:rows[0][0]}));b.setAttribute('aria-pressed',String(g===state.group));groups.append(b)});
 const body=el('div',null,'desk-body'),index=el('aside',null,'desk-index');
 index.append(el('h2',section),el('p',subtitle));
 const groupItems=items.filter(it=>it.g===state.group);
 const mobileIndex=el('select',null,'desk-mobile-index');mobileIndex.setAttribute('aria-label',section+'功能目录');
 for(const item of groupItems){
   const option=el('option',item.title);option.value=item.id;mobileIndex.append(option);
   const b=deskButton(item.title,()=>openDeskItem(item));b.setAttribute('aria-current',item.id===id?'page':'false');index.append(b);
 }
 mobileIndex.value=id;mobileIndex.onchange=()=>openDeskItem(groupItems.find(item=>item.id===mobileIndex.value));
 index.append(mobileIndex);
 const panel=el('article',null,'desk-panel'),top=el('div',null,'panel-heading');
 top.append(el('h2',title),el('small','本地演示'));panel.append(top);
 if(sheets.length>1){
   const tabs=el('div',null,'sheet-tabs');sheets.forEach((r,i)=>{const b=deskButton(r[2],()=>{state.sheet=i;renderWorkbench()});b.setAttribute('aria-pressed',String(i===state.sheet));tabs.append(b)});panel.append(tabs);
 }else if(id!=='overview')panel.append(el('p',tab,'panel-sub'));
 if(id==='overview'){
   const metrics=el('div',null,'desk-metrics');
   for(const [value,label] of [[records[who].length,'当前人格记忆'],['02','固定人格'],['00','真实连接']]){
     const m=el('div');m.append(el('b',String(value)),el('span',label));metrics.append(m);
   }top.append(metrics);top.classList.add('overview-heading');
 }
 const layout=el('div',null,'detail-columns'),ledger=el('section',null,'detail-ledger '+mode);
 ledger.append(el('h3',({timeline:'记录时间线',flow:'处理顺序',compose:'草稿与记录',gallery:'素材',roster:'名册'})[mode]||'观测记录'));
 if(id==='assets'&&mode==='gallery')appendCollectionEntry(ledger);
 else if(id==='personas')ledger.append(el('p','原版伊蕾希娅　／　校园版伊蕾希娅'));
 else ledger.append(el('p','暂无记录','ledger-empty'));
 const form=el('form',null,'desk-form');form.append(el('h3',fields.length?'预览选项':'打开页面'));
 const result=el('section',null,'result-slip');result.setAttribute('role','status');
 fields.forEach(field=>{
   const control=makeDeskField(field,values[field.name],value=>{values[field.name]=value;state.results.delete(key);result.hidden=true});
   form.append(control);
 });
 const button=el('button',action,'desk-action');button.type='submit';form.append(button);
 function paintResult(snapshot){
   result.hidden=!snapshot;if(!snapshot)return;result.className='result-slip';result.replaceChildren(el('small','本地预览'));
   if(mode==='search'){
     const q=snapshot['原问题'].trim(),names=records[who].filter(record=>q&&(snapshot['匹配范围']==='仅标题'?record[0]:record.slice(0,3).join(' ')).includes(q));
     result.append(el('h3','匹配 '+names.length+' 条记忆'));
     for(const record of names.slice(0,6))result.append(deskButton(record[0]+'　↗',()=>{sel=records[who].indexOf(record);memoryFilter='';go('memory')},'result-link'));
     if(!names.length)result.append(el('p','试试输入星名中的一个字。'));
    }else if(mode==='chat'){
     result.append(el('h3',snapshot['会话']),el('p','我 · '+snapshot['输入'],'chat-written'));
   }else if(mode==='compose'){
     result.append(el('h3',snapshot['标题']||title+'草稿'),el('p',snapshot['正文']||snapshot['候选文本']||''),el('small',Object.entries(snapshot).filter(([k])=>!['正文','候选文本','标题'].includes(k)).map(([k,v])=>k+' · '+v).join('　')));
   }else if(mode==='appearance'){
     result.classList.add(snapshot['主题']==='晨光'?'dawn-swatch':'night-swatch');result.style.backdropFilter=snapshot['磨砂']==='柔雾'?'blur(18px)':'blur(2px)';result.append(el('h3','月蚀观测台'),el('p',Object.values(snapshot).join(' · ')));
   }else{
     result.append(el('h3',action.replace(/^预览|^查看|^展开/,'')),el('p',Object.entries(snapshot).map(([k,v])=>k+' · '+v).join('　/　')),el('small',note));
   }
 }
 form.onsubmit=e=>{e.preventDefault();if(['home','edit','memory'].includes(mode)){memoryFilter='';go(mode);return}
   const snapshot={...values};state.results.set(key,snapshot);paintResult(snapshot);
 };
 paintResult(state.results.get(key));form.append(result);layout.append(ledger,form);panel.append(layout);body.append(index,panel);desk.append(mast,groups,body);
}
