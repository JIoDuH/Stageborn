  // Prepared scenes are templates. No live screen IDs or network credentials are persisted.
  const scenesKey='stageborn.scenes.v1',startupSceneKey='stageborn.scenes.startup.v1';
  let scenes=[],sceneSnapshot=null,sceneReadError=null,sceneBusy=false,sceneSwitch=null;
  const scenePlacements=new Map();
  const templateKind=item=>item.kind==='group'?'group':'scene';
  const preparedScenes=()=>scenes.filter(item=>templateKind(item)==='scene');
  const sceneFolders=item=>Array.isArray(item.folders)?item.folders:[];
  function sceneInCollection(item,id,recent){return id==='all'||id==='favorite'&&!!item.favorite||id==='recent'&&recent.has(item.id)||sceneFolders(item).includes(id);}
  function validScene(item){
    if(!item||item.kind!==undefined&&!['group','scene'].includes(item.kind)||typeof item.id!=='string'||typeof item.name!=='string'||
      !Array.isArray(item.screens)||item.screens.length>64||!item.screens.every(s=>s&&['window','network'].includes(s.type)&&Array.isArray(s.tracks))||
      !Array.isArray(item.groups)||!item.groups.length||item.groups.length>65)return false;
    const [root,...children]=item.groups,kind=templateKind(item);
    if(!root||root.parent!==undefined||root.kind!==undefined&&root.kind!==kind||kind==='group'&&children.length)return false;
    const keys=new Set(),seen=[];
    for(const [i,row] of item.groups.entries()){
      if(!row||!Array.isArray(row.tracks)||!Array.isArray(row.members)||row.members.length>item.screens.length||i>0&&(row.kind!=='group'||row.parent!==0||row.position!==undefined&&row.position!==i-1||typeof row.name!=='string'||typeof row.groupKey!=='string'||!row.groupKey||keys.has(row.groupKey)))return false;
      if(i>0)keys.add(row.groupKey);
      seen.push(...row.members);
    }
    // Slot ordering is root direct screens followed by child groups, exactly
    // once each; older flat templates meet the same rule.
    return seen.length===item.screens.length&&seen.every((n,i)=>n===i);
  }
  try{
    sceneSnapshot=localStorage.getItem(scenesKey);
    const entries=JSON.parse(sceneSnapshot??'[]');
    if(!Array.isArray(entries)||!entries.every(validScene)||new Set(entries.map(x=>x.id)).size!==entries.length)throw Error('invalid scene catalog');
    scenes=entries;
  }catch(error){sceneReadError=error;}
  function commitScenes(next){
    try{
      if(sceneReadError)throw sceneReadError;
      if(localStorage.getItem(scenesKey)!==sceneSnapshot)throw Error('scene storage changed; reopen before editing');
      if(!next.every(validScene))throw Error('invalid scene');
      const encoded=JSON.stringify(next);
      localStorage.setItem(scenesKey,encoded);sceneSnapshot=encoded;scenes=next;
      for(const id of scenePlacements.keys())if(!next.some(item=>item.id===id))scenePlacements.delete(id);
      renderScenesCatalog();return true;
    }catch(error){say(t('Не удалось сохранить шаблон: ')+error.message);return false;}
  }
  async function saveScene(group,copy){
    if(!libraryReady||pendingWrites||sessionRestoring)return say(t('Дождись готовности медиатеки.'));
    const live=()=>screenGroups.get(group.id)===group&&!sessionRestoring;
    if(!live())return;
    const kind=group.kind==='scene'?'scene':'group';
    const existing=!copy&&scenes.find(scene=>scene.id===group.sceneId&&templateKind(scene)===kind);
    if(existing?.screens.length&&!groupTargetIds(group).length&&!await askDialog(t('Сохранить пустой шаблон вместо ранее сохранённых экранов?'),null,'Сохранить'))return;
    const name=existing?group.name:(await askDialog(kind==='scene'?'Название сцены':'Название группы',group.name,'Сохранить'))?.trim();
    if(!name||!live())return;
    const placements=groupTargetIds(group);
    const {missing,...state}=captureSession(group);
    const item=JSON.parse(JSON.stringify({id:existing?.id||crypto.randomUUID(),name,kind,...state}));
    item.groups[0].name=name;item.groups[0].kind=kind;
    if(missing&&!await askDialog(t('Некоторые файлы удалены из медиатеки (')+missing+t('). Сохранить без них?'),null,'Сохранить'))return;
    if(!live())return;
    // Keep collection membership on overwrite, including changes made while the dialog was open.
    const previous=scenes.find(s=>s.id===group.sceneId&&templateKind(s)===kind);
    if(previous){item.folders=[...sceneFolders(previous)];item.favorite=!!previous.favorite;}
    if(commitScenes([...scenes.filter(s=>s.id!==item.id),item])){
      group.sceneId=item.id;group.name=name;if(kind==='scene')scenePlacements.set(item.id,placements);renderScreens();renderPlaylist();say(t(kind==='scene'?'Сцена сохранена: ':'Группа сохранена: ')+name);
    }
  }
  function sceneDialog(title,build){
    return new Promise(resolve=>{
      const d=document.createElement('dialog');d.className='effectDialog sceneDialog';
      const form=document.createElement('form');form.method='dialog';
      const heading=document.createElement('h2');heading.textContent=t(title);form.append(heading);
      const read=build(form);d.append(form);document.body.append(d);
      d.onclose=()=>{const result=read(d.returnValue);d.remove();resolve(result);};d.showModal();
    });
  }
  function sceneAction(form,value,label,primary=false){
    const b=document.createElement('button');b.value=value;b.textContent=t(label);if(primary)b.className='primary';else b.formNoValidate=true;form.append(b);return b;
  }
  function sceneScreenCandidates(){
    return [...screens].filter(([id,screen])=>id!=='controller'&&!screen.window?.closed&&!screen.remote?.closed&&!screen.webBusy)
      .map(([id,screen])=>({id,type:screen.remote?'network':'window',name:getScreenName(id),group:groupOfScreen(id)?.name,ready:screen.ready}));
  }
  // Match exact, unambiguous names before occupying any remaining compatible slot.
  function defaultSceneAssignments(slots,candidates,preferred=[]){
    const used=new Set(),ids=slots.map(()=>null);
    slots.forEach((slot,i)=>{
      const match=candidates.find(c=>c.id===preferred[i]&&c.type===slot.type&&!used.has(c.id));
      if(match){ids[i]=match.id;used.add(match.id);}
    });
    slots.forEach((slot,i)=>{
      if(ids[i])return;
      const matching=candidates.filter(c=>c.type===slot.type&&c.name===slot.name&&!used.has(c.id));
      if(matching.length===1){ids[i]=matching[0].id;used.add(ids[i]);}
    });
    slots.forEach((slot,i)=>{
      if(ids[i])return;
      const match=candidates.find(c=>c.type===slot.type&&!used.has(c.id));
      if(match){ids[i]=match.id;used.add(match.id);}
    });
    return ids;
  }
  function sceneDeviceLabel(candidate){
    return candidate.name+' · '+t(candidate.type==='network'?'Сетевой экран':'Локальный экран')+
      (candidate.group?' · '+candidate.group:'')+(candidate.ready?'':' · '+t('Ожидает подключения'));
  }
  function remainingNetworkSlots(){return Math.max(0,8-[...screens.values()].filter(s=>s.remote&&!s.window?.closed&&!s.remote.closed).length);}
  function preferredSceneSlots(item,candidates,remembered,groups){
    const preferred=item.screens.map((slot,i)=>candidates.some(c=>c.id===remembered?.[i]&&c.type===slot.type)?remembered[i]:null);
    const used=new Set(preferred.filter(Boolean));
    for(const row of item.groups.slice(1)){
      const matches=groups.filter(g=>g.kind==='group'&&g.groupKey===row.groupKey);
      if(matches.length!==1)continue;
      const available=candidates.filter(c=>matches[0].ids.includes(c.id)&&!used.has(c.id));
      for(const named of [true,false])for(const i of row.members){
        if(preferred[i])continue;
        const slot=item.screens[i],compatible=available.filter(c=>c.type===slot.type&&!used.has(c.id));
        const sameName=compatible.filter(c=>c.name===slot.name);
        const match=named?(sameName.length===1?sameName[0]:null):compatible[0];
        if(match){preferred[i]=match.id;used.add(match.id);}
      }
    }
    return preferred;
  }
  async function chooseSceneAssignments(item,candidates){
    const preferred=preferredSceneSlots(item,candidates,scenePlacements.get(item.id),[...screenGroups.values()]);
    const defaults=defaultSceneAssignments(item.screens,candidates,preferred);
    return sceneDialog(t('Назначение экранов')+' · '+item.name,form=>{
      const note=document.createElement('p');note.textContent=t('Новая сцена запустится автоматически после подготовки всех экранов. Прежняя сцена продолжает работать до общего момента переключения. Сохранённые шаблоны и подключения останутся.');form.append(note);
      const fields=item.screens.map((slot,i)=>{
        const label=document.createElement('label'),select=document.createElement('select');
        label.textContent=(i+1)+'. '+(slot.name||t('Экран'))+' · '+t(slot.type==='network'?'Сетевой экран':'Локальный экран');
        select.add(new Option(t('Создать новый экран'),''));
        for(const candidate of candidates.filter(c=>c.type===slot.type))select.add(new Option(sceneDeviceLabel(candidate),candidate.id));
        select.value=defaults[i]||'';label.append(select);form.append(label);return select;
      });
      const actions=document.createElement('div');actions.className='dialogActions';form.append(actions);
      sceneAction(actions,'cancel','Отмена');const confirm=sceneAction(actions,'open','Запустить сцену',true);
      const status=document.createElement('small');status.setAttribute('role','status');form.insertBefore(status,actions);
      function validate(){
        const values=fields.map(select=>select.value);
        const tooMany=item.screens.filter((slot,i)=>slot.type==='network'&&!values[i]).length>remainingNetworkSlots();
        confirm.disabled=tooMany||new Set(values.filter(Boolean)).size!==values.filter(Boolean).length;
        status.textContent=tooMany?t('Недостаточно свободных сетевых экранов'):'';
      }
      const previous=fields.map(select=>select.value);
      fields.forEach((select,i)=>select.onchange=()=>{
        // Selecting an already assigned compatible device swaps the two positions.
        const other=select.value&&fields.findIndex((field,j)=>j!==i&&field.value===select.value);
        if(other!==''&&other>=0)fields[other].value=previous[i];
        fields.forEach((field,j)=>previous[j]=field.value);validate();
      });validate();
      return value=>value==='open'&&!confirm.disabled?fields.map(select=>select.value||null):null;
    });
  }
  async function createScene(){
    if(sceneBusy||sessionRestoring)return;
    sceneBusy=true;
    const opened=[];
    try{
      const free=new Set(freeCreationTargets(sceneScreenCandidates().map(c=>c.id)));
      const candidates=sceneScreenCandidates().filter(c=>free.has(c.id));
      const config=await sceneDialog('Создание сцены',form=>{
        function field(label,type,value){
          const row=document.createElement('label'),input=document.createElement('input');
          row.textContent=t(label);input.type=type;input.value=value;input.required=true;
          if(type==='number'){input.min=0;input.max=label==='Новые сетевые экраны'?remainingNetworkSlots():32;input.step=1;}else input.maxLength=120;
          row.append(input);form.append(row);return input;
        }
        const name=field('Название сцены','text','');
        const checks=[];
        if(candidates.length){
          const heading=document.createElement('strong');heading.textContent=t('Использовать существующие экраны');form.append(heading);
          for(const candidate of candidates){
            const row=document.createElement('label'),input=document.createElement('input');row.className='inlineSetting';input.type='checkbox';
            input.checked=selectedScreenIds.has(candidate.id);checks.push([input,candidate.id]);
            row.append(input,document.createTextNode(sceneDeviceLabel(candidate)));form.append(row);
          }
        }
        const local=field('Новые локальные экраны','number',0),network=field('Новые сетевые экраны','number',0);
        function validate(){const total=Number(local.value)+Number(network.value)+checks.filter(([input])=>input.checked).length;local.setCustomValidity(total>64?t('Не более 64 экранов в сцене'):'');}
        local.oninput=network.oninput=validate;checks.forEach(([input])=>input.onchange=validate);validate();
        const actions=document.createElement('div');actions.className='dialogActions';form.append(actions);
        sceneAction(actions,'cancel','Отмена');sceneAction(actions,'create','Создать сцену',true);
        return value=>value==='create'?{name:name.value.trim(),local:Number(local.value),network:Number(network.value),existing:checks.filter(([input])=>input.checked).map(([,id])=>id)}:null;
      });
      if(!config?.name)return;
      if(config.network>remainingNetworkSlots())throw Error(t('Недостаточно свободных сетевых экранов'));
      for(let i=0;i<config.local;i++){const id=openScreen();if(!id)throw Error(t('Разреши всплывающие окна для Stageborn.'));opened.push(id);}
      for(let i=0;i<config.network;i++)opened.push(await openNetwork());
      if(freeCreationTargets(config.existing).length!==config.existing.length)throw Error(t('Назначенный экран больше недоступен.'));
      const group=makeGroup(config.name,[],{kind:'scene'});
      for(const id of [...config.existing,...opened])moveGroupMember(id,group);
      selectGroup(group);
      say(t('Сцена создана. Добавьте материалы и сохраните её.'));
    }catch(error){
      for(const id of opened){const screen=screens.get(id);if(screen){closeScreenWindow(screen).catch(console.warn);releaseScreenState(id);screens.delete(id);}}
      renderScreens();renderPlaylist();say(error.message);
    }finally{sceneBusy=false;}
  }
  async function loadScene(item,forceAssignment=false){
    if(sceneSwitch?.id===item.id){sceneSwitch.controller.abort();return;}
    if(sceneBusy||sessionRestoring||!validScene(item))return;
    sceneBusy=true;
    try{
      const candidates=sceneScreenCandidates();
      const remembered=scenePlacements.get(item.id);
      const validRemembered=Array.isArray(remembered)&&remembered.length===item.screens.length&&
        new Set(remembered).size===remembered.length&&remembered.every((id,i)=>candidates.some(c=>c.id===id&&c.type===item.screens[i].type));
      // Once assigned, Open prepares and launches in one action. The context menu always allows remapping.
      const assignments=templateKind(item)==='scene'&&item.screens.length&&(candidates.length||forceAssignment)?
        !forceAssignment&&validRemembered?[...remembered]:await chooseSceneAssignments(item,candidates):item.screens.map(()=>null);
      if(!assignments)return;
      if(item.screens.filter((s,i)=>s.type==='network'&&!assignments[i]).length>remainingNetworkSlots())return say(t('Недостаточно свободных сетевых экранов'));
      const controller=new AbortController();
      if(templateKind(item)==='scene'&&item.screens.length){
        sceneSwitch={id:item.id,controller};renderScenesCatalog();
      }
      const restored=await restoreSession(item,false,true,assignments,controller.signal);
      if(restored&&templateKind(item)==='scene'){
        const group=groupFor(activeScreenId);
        if(group?.sceneId===item.id)scenePlacements.set(item.id,groupTargetIds(group));
      }
      return restored;
    }finally{sceneBusy=false;if(sceneSwitch){sceneSwitch=null;renderScenesCatalog();}}
  }
  function updateSceneMetadata(id,patch){
    if(!scenes.some(item=>item.id===id))return false;
    return commitScenes(scenes.map(item=>item.id===id?{...item,...patch(item)}:item));
  }
  function assignScenes(ids,folderId){
    if(!catalog.folders.some(folder=>folder.id===folderId))return false;
    const wanted=new Set(ids);
    if(!scenes.some(item=>wanted.has(item.id)))return false;
    return commitScenes(scenes.map(item=>wanted.has(item.id)?{...item,folders:[...new Set([...sceneFolders(item),folderId])]}:item));
  }
  function unlinkSceneCollections(ids){
    if(!scenes.some(item=>sceneFolders(item).some(id=>ids.has(id))))return true;
    return commitScenes(scenes.map(item=>sceneFolders(item).some(id=>ids.has(id))?{...item,folders:sceneFolders(item).filter(id=>!ids.has(id))}:item));
  }
  async function chooseSceneCollections(item){
    const selected=await sceneDialog(t('Коллекции: ')+item.name,form=>{
      const checks=[],path=createFolderPathResolver(catalog.folders);
      if(!catalog.folders.length){const note=document.createElement('p');note.textContent=t('Сначала создайте коллекцию в медиатеке.');form.append(note);}
      for(const folder of catalog.folders){
        const label=document.createElement('label'),input=document.createElement('input');
        label.className='inlineSetting';input.type='checkbox';input.checked=sceneFolders(item).includes(folder.id);
        checks.push([input,folder.id]);label.append(input,document.createTextNode(path(folder.id)));form.append(label);
      }
      const actions=document.createElement('div');actions.className='dialogActions';form.append(actions);
      sceneAction(actions,'cancel','Отмена');sceneAction(actions,'save','Сохранить',true).disabled=!checks.length;
      return value=>value==='save'?checks.filter(([input])=>input.checked).map(([,id])=>id):null;
    });
    if(selected)updateSceneMetadata(item.id,()=>({folders:selected.filter(id=>catalog.folders.some(folder=>folder.id===id))}));
  }
  function scenePreviewData(item,lookup){
    const material=key=>{const file=lookup.get(key);return {file,name:file?.name||String(key),missing:!file||!!file.missing};};
    const tracks=keys=>(keys||[]).map(material);
    return {groupTracks:tracks(item.groups[0].tracks),groups:item.groups.slice(1).map(row=>({name:row.name,tracks:tracks(row.tracks),members:row.members})),screens:item.screens.map((screen,index)=>{
      const key=screen.battlemap?.base??screen.visual;
      return {name:screen.name,index,type:screen.type,visual:key==null?null:material(key),map:!!screen.battlemap,
        web:!!screen.webSource?.url,tracks:tracks(screen.tracks)};
    })};
  }
  function previewScene(item){
    document.querySelector('.scenePreviewDialog')?.close();
    const data=scenePreviewData(item,new Map(files.map(file=>[fileKeys.get(file),file])));
    const d=document.createElement('dialog');d.className='effectDialog scenePreviewDialog';
    const title=document.createElement('h2');title.textContent=t(templateKind(item)==='scene'?'Сцена':'Группа')+' · '+item.name;
    const content=document.createElement('div');content.className='scenePreviewContent';
    const playlist=(label,tracks)=>{
      const details=document.createElement('details');details.className='scenePlaylistPreview';
      const summary=document.createElement('summary');summary.textContent=t(label)+' · '+tracks.length;details.append(summary);
      if(tracks.length){const list=document.createElement('ol');for(const track of tracks){const li=document.createElement('li');li.textContent=track.missing?t('Файл недоступен')+' · '+track.name:track.name;li.classList.toggle('sceneMissing',track.missing);list.append(li);}details.append(list);}
      else{const empty=document.createElement('p');empty.textContent=t('Плейлист пуст.');details.append(empty);}
      return details;
    };
    content.append(playlist(templateKind(item)==='scene'?'Плейлист сцены':'Плейлист группы',data.groupTracks));
    function previewScreens(target,screens){
      const grid=document.createElement('div');grid.className='scenePreviewScreens';
      for(const screen of screens){
      const card=document.createElement('section');card.className='scenePreviewScreen';
      const name=document.createElement('h3');name.textContent=(screen.index+1)+'. '+(screen.name||t('Экран'));
      const type=document.createElement('small');type.textContent=t(screen.type==='network'?'Сетевой экран':'Локальный экран');
      card.append(name,type);
      const visual=document.createElement('div');visual.className='scenePreviewVisual';
      if(screen.visual?.file&&!screen.visual.missing)attachScreenPreview(visual,{visualFile:screen.visual.file});
      else{const blank=document.createElement('span');blank.textContent=screen.visual?.missing?'⚠':screen.web?'Web Source':'—';visual.append(blank);}
      const caption=document.createElement('small');caption.textContent=screen.visual?(screen.map?t('Боевая карта')+' · ':'')+screen.visual.name+(screen.visual.missing?' · '+t('Файл недоступен'):''):screen.web?'Web Source':t('Нет материала');
      if(screen.visual?.missing)caption.className='sceneMissing';
        card.append(visual,caption,playlist('Плейлист экрана',screen.tracks));grid.append(card);
      }
      target.append(grid);
    }
    const nested=new Set(data.groups.flatMap(group=>group.members));
    previewScreens(content,data.screens.filter(screen=>!nested.has(screen.index)));
    for(const group of data.groups){
      const section=document.createElement('section');section.className='scenePreviewGroup';
      const title=document.createElement('h3');title.textContent=t('Группа')+' · '+group.name;section.append(title,playlist('Плейлист группы',group.tracks));
      previewScreens(section,group.members.map(i=>data.screens[i]));content.append(section);
    }
    const actions=document.createElement('div');actions.className='dialogActions';
    const close=document.createElement('button');close.type='button';close.textContent=t('Закрыть');close.onclick=()=>d.close();actions.append(close);
    d.append(title,content,actions);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
  }
  function renderScenesCatalog(terms=(document.querySelector('#mediaSearch').value||'').toLocaleLowerCase().split(/\s+/).filter(Boolean)){
    for(const kind of ['group','scene']){
      const list=document.querySelector(kind==='group'?'#filesGroups':'#filesScenes');
      const recent=new Set(scenes.slice(-30).map(item=>item.id));
      const entries=scenes.filter(item=>templateKind(item)===kind&&sceneInCollection(item,collectionId,recent)&&!missingOnly&&terms.every(term=>item.name.toLocaleLowerCase().includes(term)));
      list.parentElement.hidden=!['all',kind].includes(mediaCategory)||(mediaCategory==='all'&&!entries.length);list.replaceChildren();
      if(list.parentElement.hidden)continue;
      if(!entries.length&&mediaCategory===kind&&collectionId==='all'&&!terms.length&&!missingOnly){
        const b=document.createElement('button');b.textContent=t(kind==='group'?'Создать группу':'Создать сцену');b.onclick=()=>kind==='group'?createGroup():createScene();list.append(b);
      }
      for(const item of entries){
        const row=document.createElement('div');row.className='item sceneCard';
        const thumb=document.createElement('button');thumb.type='button';thumb.className='thumb';thumb.textContent=kind==='group'?'▦':'▣';thumb.title=t('Предпросмотр');thumb.setAttribute('aria-label',t('Предпросмотр')+' · '+item.name);thumb.onclick=()=>previewScene(item);
        const name=document.createElement('span');name.className='name';name.textContent=item.name;
        const info=document.createElement('small');info.textContent=t(kind==='group'?'Группа':'Сцена')+' · '+item.screens.length+' '+t('экр.');
        const open=document.createElement('button');open.type='button';open.textContent=t(sceneSwitch?.id===item.id?'Отменить запуск сцены':'Открыть');open.disabled=!!sceneSwitch&&sceneSwitch.id!==item.id;open.onclick=()=>loadScene(item);row.append(thumb,name,info,open);row.ondblclick=e=>{if(!e.target.closest('button'))loadScene(item);};
        row.draggable=true;row.ondragstart=e=>{e.dataTransfer.setData('application/x-stageborn-scene-items',JSON.stringify([item.id]));e.dataTransfer.effectAllowed='copy';};
        row.oncontextmenu=e=>{e.preventDefault();const actions=[
          ['preview','Предпросмотр',()=>previewScene(item)],
          ['folder',kind==='group'?'Открыть сохранённую группу':'Открыть подготовленную сцену',()=>loadScene(item)],
        ];if(kind==='scene')actions.push(['folder','Назначить экраны',()=>loadScene(item,true)]);const metadata=[['folder','Добавить в коллекции',()=>chooseSceneCollections(item)],['star',item.favorite?'Убрать из избранного':'Добавить в избранное',()=>updateSceneMetadata(item.id,s=>({favorite:!s.favorite}))]];
        const remove=[['trash',kind==='group'?'Удалить группу':'Удалить сцену',async()=>{if(await askDialog(t(kind==='group'?'Удалить группу?':'Удалить сцену?')+' '+item.name,null,'Удалить'))commitScenes(scenes.filter(s=>s.id!==item.id));}]];if(kind==='scene'&&item.kind===undefined)actions.push(['folder','Переместить в группы',async()=>{
          if(!await askDialog(t('Переместить в группы?')+' '+item.name,null,'Сохранить'))return;
          if(commitScenes(scenes.map(s=>s.id===item.id?{...s,kind:'group',groups:s.groups.map(g=>({...g,kind:'group'}))}:s))){
            for(const group of screenGroups.values())if(group.sceneId===item.id)group.kind='group';renderScreens();renderPlaylist();
          }
        }]);popupMenu(e,[actions,metadata,remove]);};
        list.append(row);
      }
    }
  }
  async function offerSceneStartup(){
    if(!libraryReady||sessionRestoring||screens.size>1)return;
    try{if(localStorage.getItem(startupSceneKey)==='off')return;}catch{}
    const result=await sceneDialog(preparedScenes().length?'Открыть подготовленную сцену или создать новую?':'Подготовленных сцен пока нет',form=>{
      if(preparedScenes().length)sceneAction(form,'open','Открыть подготовленную сцену',true);
      sceneAction(form,'create','Создать сцену',!preparedScenes().length);
      sceneAction(form,'free','Продолжить без сцены');
      const row=document.createElement('label'),check=document.createElement('input');check.type='checkbox';row.className='inlineSetting';row.append(check,t('Больше не показывать при запуске'));form.append(row);
      return value=>({value,skip:check.checked});
    });
    if(result.skip)try{localStorage.setItem(startupSceneKey,'off');}catch{}
    if(result.value==='create')return createScene();
    if(result.value==='open'){document.querySelector('#mediaTabs [data-category=scene]').click();}
  }
  document.querySelector('#sceneStartupSetting').onchange=e=>{
    try{localStorage.setItem(startupSceneKey,e.target.checked?'on':'off');}catch(error){say(error.message);}
  };
  try{document.querySelector('#sceneStartupSetting').checked=localStorage.getItem(startupSceneKey)!=='off';}catch{}
