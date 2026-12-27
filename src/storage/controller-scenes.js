  // Prepared scenes are templates. No live screen IDs or network credentials are persisted.
  const scenesKey='stageborn.scenes.v1',startupSceneKey='stageborn.scenes.startup.v1';
  let scenes=[],sceneSnapshot=null,sceneReadError=null,sceneBusy=false;
  function validScene(item){
    return !!item&&typeof item.id==='string'&&typeof item.name==='string'&&Array.isArray(item.screens)&&item.screens.length>0&&item.screens.length<=64&&
      item.screens.every(s=>s&&['window','network'].includes(s.type)&&Array.isArray(s.tracks))&&
      Array.isArray(item.groups)&&item.groups.length===1&&Array.isArray(item.groups[0]?.tracks)&&
      Array.isArray(item.groups[0].members)&&item.groups[0].members.length===item.screens.length&&
      item.groups[0].members.every((n,i)=>n===i);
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
      renderScenesCatalog();return true;
    }catch(error){say(t('Не удалось сохранить сцену: ')+error.message);return false;}
  }
  async function saveScene(group,copy){
    if(!libraryReady||pendingWrites||sessionRestoring)return say(t('Дождись готовности медиатеки.'));
    if(!screenGroups.has(group.id)||!group.ids.length)return;
    const existing=!copy&&scenes.find(scene=>scene.id===group.sceneId);
    const name=existing?group.name:(await askDialog('Название сцены',group.name,'Сохранить'))?.trim();
    if(!name||!screenGroups.has(group.id))return;
    const {missing,...state}=captureSession(group);
    const item=JSON.parse(JSON.stringify({id:existing?.id||crypto.randomUUID(),name,...state}));
    item.groups[0].name=name;
    if(missing&&!await askDialog(t('Некоторые файлы удалены из медиатеки (')+missing+t('). Сохранить без них?'),null,'Сохранить'))return;
    if(commitScenes([...scenes.filter(s=>s.id!==item.id),item])){
      group.sceneId=item.id;group.name=name;renderScreens();renderPlaylist();say(t('Сцена сохранена: ')+name);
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
  async function createScene(){
    if(sceneBusy||sessionRestoring)return;
    sceneBusy=true;
    const opened=[];
    try{
      const config=await sceneDialog('Создание сцены',form=>{
        function field(label,type,value){
          const row=document.createElement('label'),input=document.createElement('input');
          row.textContent=t(label);input.type=type;input.value=value;input.required=true;
          if(type==='number'){input.min=0;input.max=label==='Сетевые экраны'?Math.max(0,8-[...screens.values()].filter(s=>s.remote).length):32;input.step=1;}else input.maxLength=120;
          row.append(input);form.append(row);return input;
        }
        const name=field('Название сцены','text',''),local=field('Локальные экраны','number',1),network=field('Сетевые экраны','number',0);
        function validate(){local.setCustomValidity(Number(local.value)+Number(network.value)<1?t('Добавьте хотя бы один экран'):'');}
        local.oninput=network.oninput=validate;
        const actions=document.createElement('div');actions.className='dialogActions';form.append(actions);
        sceneAction(actions,'cancel','Отмена');sceneAction(actions,'create','Создать сцену',true);
        return value=>value==='create'?{name:name.value.trim(),local:Number(local.value),network:Number(network.value)}:null;
      });
      if(!config?.name||config.local+config.network<1)return;
      for(let i=0;i<config.local;i++){const id=openScreen();if(!id)throw Error(t('Разреши всплывающие окна для Stageborn.'));opened.push(id);}
      for(let i=0;i<config.network;i++)opened.push(await openNetwork());
      const group=makeGroup(config.name,opened);selectGroup(group);
      say(t('Сцена создана. Добавьте материалы и сохраните её.'));
    }catch(error){
      for(const id of opened){const screen=screens.get(id);if(screen){closeScreenWindow(screen).catch(console.warn);releaseScreenState(id);screens.delete(id);}}
      renderScreens();renderPlaylist();say(error.message);
    }finally{sceneBusy=false;}
  }
  async function loadScene(item){
    if(sceneBusy||sessionRestoring||!validScene(item))return;
    if(item.screens.filter(s=>s.type==='network').length+[...screens.values()].filter(s=>s.remote).length>8)return say(t('Недостаточно свободных сетевых экранов'));
    sceneBusy=true;
    try{return await restoreSession(item,false,true);}
    finally{sceneBusy=false;}
  }
  function renderScenesCatalog(terms=(document.querySelector('#mediaSearch').value||'').toLocaleLowerCase().split(/\s+/).filter(Boolean)){
    const list=document.querySelector('#filesScenes');
    list.parentElement.hidden=!['all','scene'].includes(mediaCategory)||(mediaCategory==='all'&&!scenes.length);list.replaceChildren();
    if(list.parentElement.hidden)return;
    const entries=scenes.filter(scene=>terms.every(term=>scene.name.toLocaleLowerCase().includes(term)));
    if(!entries.length&&mediaCategory==='scene'){
      const b=document.createElement('button');b.textContent=t('Создать сцену');b.onclick=createScene;list.append(b);
    }
    for(const scene of entries){
      const row=document.createElement('div');row.className='item sceneCard';
      const thumb=document.createElement('span');thumb.className='thumb';thumb.textContent='▣';
      const name=document.createElement('span');name.className='name';name.textContent=scene.name;
      const info=document.createElement('small');info.textContent=t('Сцена')+' · '+scene.screens.length+' '+t('экр.');
      const open=document.createElement('button');open.type='button';open.textContent=t('Открыть');open.onclick=()=>loadScene(scene);row.append(thumb,name,info,open);row.ondblclick=e=>{if(e.target!==open)loadScene(scene);};
      row.oncontextmenu=e=>{e.preventDefault();popupMenu(e,[[['folder','Открыть подготовленную сцену',()=>loadScene(scene)],['trash','Удалить сцену',async()=>{if(await askDialog(t('Удалить сцену?')+' '+scene.name,null,'Удалить'))commitScenes(scenes.filter(s=>s.id!==scene.id));}]]]);};
      list.append(row);
    }
  }
  async function offerSceneStartup(){
    if(!libraryReady||sessionRestoring||screens.size>1)return;
    try{if(localStorage.getItem(startupSceneKey)==='off')return;}catch{}
    const result=await sceneDialog(scenes.length?'Открыть подготовленную сцену или создать новую?':'Подготовленных сцен пока нет',form=>{
      if(scenes.length)sceneAction(form,'open','Открыть подготовленную сцену',true);
      sceneAction(form,'create','Создать сцену',!scenes.length);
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
