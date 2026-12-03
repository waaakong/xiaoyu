const fs = require('node:fs');
const path = require('node:path');

module.exports = function installMomentJournal({target, rewrite}) {
  for (const [dir,name] of [['ui','moment-journal.js'],['ui','moment-reply-settings.js'],['src','device-moment-drafts.js']])
    fs.copyFileSync(path.join(__dirname,name), path.join(target,dir,name));
  fs.appendFileSync(path.join(target,'ui/vesper-station.css'), '\n' + fs.readFileSync(path.join(__dirname,'moment-journal.css'),'utf8'));
  rewrite('src/gui.js', "'continuity-desk.js','learning-inbox.js'", "'continuity-desk.js','learning-inbox.js','moment-journal.js','moment-reply-settings.js'");
  fs.copyFileSync(path.join(__dirname,'../web/media/arrival/avatar-0.webp'),path.join(target,'ui/journal-avatar.webp'));
  rewrite('src/gui.js', "'persona-archive.css','persona-0.webp'", "'persona-archive.css','journal-avatar.webp','persona-0.webp'");
  rewrite('src/gui.js', 'import {readLearningInbox', "import {deviceMomentDrafts} from './device-moment-drafts.js';\nimport {readLearningInbox");
  rewrite('src/gui.js', "if(route==='/api/vesper/album' &&", "if(route==='/api/vesper/moment-drafts' && req.method==='GET'){json(200,deviceMomentDrafts(hostRuntime.store,'list'));return;}\nif(route==='/api/vesper/album' &&");
  rewrite('src/gui.js', "if(route==='/api/learning-inbox/apply'){", "if(route.startsWith('/api/vesper/moment-drafts/')){json(200,deviceMomentDrafts(hostRuntime.store,route.slice('/api/vesper/moment-drafts/'.length),body));return;}\n        if(route==='/api/learning-inbox/apply'){");
  rewrite('src/gui.js', 'hostRuntime.wechat.context().moments.images.addBytes', 'hostRuntime.wechat.workspace().moments.images.addBytes');
  rewrite('ui/moments-workflow-ui.js', "['compose','发布与草稿']", "['compose','写动态'],['drafts','草稿箱']");
  rewrite('ui/workspace-copy.js', "moments: ['微信朋友圈', '微信朋友圈'", "moments: ['微信朋友圈', '伊蕾希娅的动态手记'");

  const file = path.join(target,'ui/moments-ui.js');
  let ui = fs.readFileSync(file,'utf8').replaceAll('\r\n','\n');
  function change(before,after) {
    if (!ui.includes(before)) throw Error('朋友圈源码已变更 '+before.slice(0,65));
    ui = ui.replace(before, () => after);
  }
  function between(start,end,replacement) {
    const a=ui.indexOf(start), b=ui.indexOf(end,a+start.length);
    if (a<0 || b<0) throw Error('找不到朋友圈区段 '+start);
    ui=ui.slice(0,a)+replacement+ui.slice(b);
  }
  ui="import {openJournalPreview,matchesJournalStatus,commentDiagnostic} from './moment-journal.js';\n"+ui;
  between('      if(!connection.config.account){','if(seq!==sequence||!isCurrent())return false;\n      if(lastResult',`      const account=connection.config.account;
      const [d,deviceDrafts]=await Promise.all([account?api('wechat/moments'):Promise.resolve({account:'',drafts:[]}),api('vesper/moment-drafts')]);
      d.drafts=[...(d.drafts??[]),...deviceDrafts].sort((a,b)=>b.updated-a.updated);
      `);
  change("await api('wechat/moments/remove',{id:d.id});", "await api(d.device?'vesper/moment-drafts/remove':'wechat/moments/remove',d.device?{draftId:d.id}:{id:d.id});if(compose?.draftId===d.id){compose.draftId=null;persist();}");
  between('    if(!compose||!composeAccount)return;', '  function clearSaved', `    if(!compose)return;
    try{localStorage.setItem(storageKey(composeAccount),JSON.stringify({draftId:compose.draftId,text:compose.text,privacy:compose.privacy,media:compose.media.map(({path,name,kind,size})=>({path,name,kind,size}))}));}catch{}
  }
`);
  change('saveTimer=null,','');
  between("    const head=node('div','moment-compose-head');","    const textWrap=",`    const head=node('header','journal-editor-head');
    head.append(node('h2','',compose.draftId?'编辑草稿':'写动态'));
    const compactPreview=button('角色预览',()=>openJournalPreview(previewCard,compactPreview),'quiet journal-preview-toggle');
    head.append(compactPreview);editor.append(head);
`);
  change("const choose=button('选择图片',()=>picker.click(),'primary');","const choose=button('＋ 添加图片',()=>picker.click(),'secondary');");
  change("const auto=button('让小鱼配图',()=>autoIllustrate(),'secondary');","const auto=button('建议配图',()=>autoIllustrate(),'quiet');auto.disabled=!data.account;");
  change("mediaActions.append(choose,library,auto,clearMedia);","mediaActions.append(choose,library);");
  change("mediaBlock.append(mediaHead,grid,mediaActions,pathRow,hint,picker);editor.append(mediaBlock);",`const advanced=node('details','journal-attachments');
    advanced.append(node('summary','','更多素材选项'),mediaHead,pathRow,auto,clearMedia,hint);
    mediaBlock.append(grid,mediaActions,advanced,picker);`);
  change("options.append(privacy);editor.append(options);","options.append(node('span','journal-label','可见范围'),privacy);");
  change("b.append(node('strong','',label),node('small','',desc));","b.append(node('strong','',label));b.title=desc;");
  change("const result=await api('wechat/moments/composition/save',","if(saveButton.disabled)return;saveButton.disabled=true;const editing=compose;const result=await api(data.account?'wechat/moments/composition/save':'vesper/moment-drafts/save',");
  change("compose.draftId=result.id;persist();notice('草稿已保存，未操作微信');await load();}catch(e){notice(e.message,true);}",`if(editing!==compose)return;compose.draftId=result.id;persist();
      if(await load()){
        const feedback=page.querySelector('.journal-save-feedback');
        if(feedback)feedback.textContent='已存草稿';
      }
    }catch(e){saveButton.disabled=false;notice(e.message,true);}`);
  change("'secondary');footer.append(publishButton,saveButton,dryButton,clearButton);editor.append(footer);",`'primary');const feedback=node('span','journal-save-feedback');feedback.setAttribute('role','status');
    footer.append(feedback,saveButton);options.append(footer);editor.append(options,mediaBlock);
    const delivery=node('div','journal-delivery');
    delivery.append(publishButton,dryButton,clearButton);editor.append(delivery);`);
  change("const avatar=node('span','moment-preview-avatar','鱼');","const avatar=node('img','moment-preview-avatar');avatar.src='/journal-avatar.webp';avatar.alt='';");
  change("node('strong','','小鱼'),node('small','','刚刚')","node('strong','','伊蕾希娅·维斯佩尔'),node('small','','角色预览')");
  change("'发布后可在微信朋友圈查看'","'本机预览'");
  change("preview.append(previewCard,node('p','moment-preview-note','这是本地预览，最终排版以微信为准。'));","preview.append(previewCard);");
  between("      status.textContent=!canPublish?",'    }\n    function paintMedia',`      status.textContent=data.account?'当前版本仅支持本地创作，微信发布通道未开放。':'尚未绑定微信，草稿保存在本机。';
      grid.hidden=!compose.media.length;
`);
  change("    const canPublish=ready&&caps.text==='ui-automation';","    const canPublish=ready&&caps.desktopPublish===true&&caps.text==='ui-automation';");
  change("if(document.activeElement!==textarea&&", "feedback.textContent='';if(document.activeElement!==textarea&&");
  change("清空正在编辑的正文和素材？本机草稿也会删除。","清空编辑区并开始新动态？已保存的草稿仍可在草稿箱中打开。");
  change("clearSaved(composeAccount);textarea.value='';","clearSaved(composeAccount);compose.privacy='private';head.querySelector('h2').textContent='写动态';textarea.value='';");
  change("const clearButton=button('清空',","const clearButton=button('新建动态',");
  between("      if(!compose.media.length){const empty=", "      compose.media.forEach", "");
  between("    grid.ondragover=", "    const mediaBlock=", "");
  change("mediaBlock.append(grid,mediaActions,advanced,picker);", `mediaBlock.append(grid,mediaActions,advanced,picker);
    mediaBlock.ondragover=e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();mediaBlock.classList.add('drop');}};
    mediaBlock.ondragleave=e=>{if(!mediaBlock.contains(e.relatedTarget))mediaBlock.classList.remove('drop');};
    mediaBlock.ondrop=async e=>{mediaBlock.classList.remove('drop');if(!e.dataTransfer.files.length)return;e.preventDefault();for(const file of e.dataTransfer.files)await addFile(file);};`);
  change("tile.ondrop=e=>{e.preventDefault();", "tile.ondrop=e=>{if(e.dataTransfer.files.length)return;e.preventDefault();e.stopPropagation();");
  change("sync(true);renderResult(resultSlot,lastResult);", `sync(true);renderResult(resultSlot,lastResult);
    for(const item of compose.media.filter(m=>m.kind==='image'&&!m.dataUrl&&!m.previewUnavailable)){
      api('wechat/moments/media?path='+encodeURIComponent(item.path)).then(info=>{
        if(!section.isConnected)return;
        if(info.base64)item.dataUrl='data:'+info.mime+';base64,'+info.base64;
        else item.previewUnavailable=true;
        paintMedia();
      }).catch(()=>{});
    }`);
  between("    intro.append(node('p','moment-eyebrow','LOCAL REVIEW')","    section.append(head);",`    intro.append(node('h2','','草稿箱'));
    head.append(intro);
`);
  between("    const count=key=>", "    const filterButtons", "    const count=key=>drafts.filter(d=>matchesJournalStatus(d,key)).length;\n");
  between("        const byFilter=reviewFilter", "        if(!byFilter)", "        const byFilter=matchesJournalStatus(d,reviewFilter);\n");
  change("['published','已投递']", "['published','已核验发布']");
  change("'微信 '+reviewAccount(d.account)", "d.device?'本机草稿':'微信 '+reviewAccount(d.account)");
  change("'继续编辑 / 审核发布'","'继续编辑'");
  change("if(compose?.text?.trim()&&compose.draftId!==d.id", "if((compose?.text?.trim()||compose?.media.length)&&compose.draftId!==d.id");
  change("const value=await api('wechat/moments/composition/load',", "const value=await api(d.device?'vesper/moment-drafts/load':'wechat/moments/composition/load',");
  change("compose={...value,media:value.media.map", "compose={...value,draftId:d.device&&data.account?null:d.id,media:value.media.map");
  change("    if(ops.length){\n      const audit=", "    paint();return section;\n  }\n  function appendReceipts(section,ops){\n    if(ops.length){\n      const audit=");
  change("    paint();return section;\n  }\n  function openCommentPolicy", "  }\n  function openCommentPolicy");
  ui="import {openMomentReplySettings} from './moment-reply-settings.js';\n"+ui;
  between("  function openCommentPolicy(data){","  function buildComments(data){",`  function openCommentPolicy(data){
    openMomentReplySettings({data,personas:getCatalog()?.personas??[],edit,node,save:async values=>{
      await api('wechat/moments/comments/policy',values);
      await refresh();notice('评论回复设置已保存');
    }});
  }
`);
  change("node('p','moment-eyebrow','COMMENTS'),","");change("transport.reason??'原生评论发送尚未核验，当前不会自动发出评论'","commentDiagnostic(transport.reason)");
  change("stats.append(node('span','',label+' '+value));","if(value)stats.append(node('span','',label+' '+value));");
  change("p.lastError));section.append(stats);","commentDiagnostic(p.lastError)));if(stats.childElementCount)section.append(stats);");
  change("}section.append(posts);","}if(data?.posts?.length)section.append(posts);");
  change("section.append(filter,list);","if(data?.comments?.length)section.append(filter);section.append(list);");
  change("pager.replaceChildren();const prev=", "pager.replaceChildren();pager.hidden=pagination.pages<=1;const prev=");
  change("'该筛选下暂无评论。'","data?.comments?.length?'当前筛选下没有评论。':'这里还没有已读取的评论。'");
  change("intro.append(node('h2','','朋友圈评论'),node('p','moment-review-sub','只处理本人动态；准确区分待处理、提交和真实送达。'));","intro.append(node('h2','','朋友圈评论'));");
  between("    page.append(node('h1','','微信朋友圈'),node('p'", "    const panels=momentSections",`    page.append(node('h1','','伊蕾希娅的动态手记'));
`);
  change("panels.compose.append(buildCompose(data,connection,canPublish),buildReview(data));", "panels.compose.append(buildCompose(data,connection,canPublish));panels.drafts.append(buildReview(data));");
  change("panels.records.append(buildReview(data));",`appendReceipts(panels.records,data.operations??[]);
    if(!data.operations?.length&&!data.publishJobs?.length&&!data.reviews?.length)panels.records.append(node('p','moment-review-empty','暂无审核记录或投递回执。'));`);
  change("other.append(otherActions);panels.compose.append(other);","other.append(otherActions);if(data.account)panels.compose.append(other);");
  change("panels.comments.append(buildComments(data.comments));",`if(data.account){
      const comments=buildComments(data.comments);
      const sync=comments.querySelector('.moment-comment-tools button.primary');
      if(sync){sync.disabled=true;sync.title='当前版本未开放微信评论同步';}
      panels.comments.append(comments);
    }else{
      panels.comments.append(node('p','moment-review-empty','接入微信后可查看当前账号的评论。'),button('前往微信接入',()=>showPage('wechatConnection'),'quiet'));
      planCard.hidden=true;
    }`);
  ui=ui.replaceAll('小鱼','伊蕾希娅');
  fs.writeFileSync(file,ui);
};
