  const visualDefaults = {transition:'fade', duration:3, brightness:100, contrast:100, saturation:100, atmosphere:'none', atmosphereIntensity:50, atmosphereSpeed:100, atmosphereSound:false, atmosphereVolume:40};
  function visualSettings(id, screen) {
    screen.visualSettings ??= {...visualDefaults};
    if(id==='controller') {screen.visualSettings.atmosphere='none';screen.visualSettings.atmosphereSound=false;}
    if(typeof groupFor==='function'&&groupFor(id)){
      const keys=inspectorTab==='atmosphere'?Object.keys(visualDefaults).filter(k=>k.startsWith('atmosphere')):Object.keys(visualDefaults).filter(k=>!k.startsWith('atmosphere'));
      for(const member of groupTargetIds(screen)){
        const device=screens.get(member);if(!device)continue;device.visualSettings??={...visualDefaults};
        if(screen.kind==='scene'){
          const appearance=scenePresentation(screen),changed=device.frameId!==appearance.frameId;
          Object.assign(device,appearance);
          if(changed&&device.ready&&!device.sceneVisualPending)sendToScreen(member,{type:'SET_FRAME',frameId:device.frameId});
        }else{for(const k of keys)device.visualSettings[k]=screen.visualSettings[k];}
        if(inspectorTab==='atmosphere')device.sceneAtmospherePending=false;
        visualSettings(member,device);
      }
    }else if(!screen.sceneVisualPending)sendToScreen(id,{type:'SET_VISUAL',settings:screen.sceneAtmospherePending?{...screen.visualSettings,atmosphereSound:false}:screen.visualSettings});
  }
  function framePanel(id,screen){
    const select=document.createElement('select');
    select.setAttribute('aria-label',t('Рамка'));
    for(const [value,label] of [['original','Оригинальная'],['dwarven','Дварфийская'],['gothic','Готическая'],['amber','Янтарная'],['imperial','Имперская'],['none','Без рамки']])select.add(new Option(t(label),value));
    select.value=screen.frameId||'original';
    select.onchange=()=>{
      screen.frameId=select.value;
      if(typeof groupFor==='function'&&groupFor(id)){
        for(const member of groupTargetIds(screen)){
          const device=screens.get(member);if(!device)continue;device.frameId=screen.frameId;
          if(!device.sceneVisualPending)sendToScreen(member,{type:'SET_FRAME',frameId:device.frameId});
        }
      }else if(!screen.sceneVisualPending)sendToScreen(id,{type:'SET_FRAME',frameId:screen.frameId});
    };
    const row=document.createElement('label');row.className='frameField';row.append(t('Рамка'),select);return row;
  }
  function visualPanel(id,screen,editing=false) {
    const panel=document.createElement('details');
    const summary=document.createElement('summary'); summary.textContent=t('Изображение и переходы'); panel.append(summary);panel.open=!!screen.visualExpanded;panel.addEventListener('toggle',()=>{screen.visualExpanded=panel.open;});
    const settings=screen.visualSettings={...visualDefaults,...screen.visualSettings};
    for(const key of ['brightness','contrast','saturation']) settings[key]=Math.max(0,Math.min(150,Math.round((Number(settings[key])||0)/25)*25));
    const field=(label,key,control)=>{const row=document.createElement('label');row.className='frameField';row.append(typeof label==='string'?t(label):label,control);panel.append(row);control.value=settings[key];control.addEventListener('input',()=>{settings[key]=control.type==='range'?Number(control.value):control.value;if(!editing)visualSettings(id,screen);});};
    const select=document.createElement('select');
    for(const [value,label] of [['fade','Растворение'],['shadow','Тьма'],['radiance','Выцветание'],['mist','Завеса тумана'],['sunblind','Ослепление'],['none','Мгновенно']])select.add(new Option(t(label),value));
    field('Переход', 'transition',select);
    for(const [key,label,min,max,step] of [['duration','Длительность, сек.',0.5,8,0.5],['brightness','Яркость, %',0,150,25],['contrast','Контрастность, %',0,150,25],['saturation','Насыщенность, %',0,150,25]]){
      const input=document.createElement('input');input.type='range';input.min=min;input.max=max;input.step=step;
      const value=document.createElement('span');value.textContent=t(label)+' '+settings[key];field(value,key,input);input.addEventListener('input',()=>value.textContent=t(label)+' '+input.value);
    }
    return panel;
  }
  function atmospherePanel(id,screen,editing=false){
    const panel=document.createElement('details');
    const summary=document.createElement('summary');summary.textContent=id==='controller'?t('Звуковая атмосфера'):t('Живые обои');panel.append(summary);panel.open=screen.atmosphereExpanded===true;summary.addEventListener('click',event=>{event.preventDefault();screen.atmosphereExpanded=!panel.open;panel.open=screen.atmosphereExpanded;});panel.className='atmospherePanel';
    const settings=screen.visualSettings;
    const select=document.createElement('select');
    for(const [v,l] of [['none','Без эффекта'],['rain','Дождь'],['storm','Гроза'],['snow','Снег'],['fog','Стелющийся туман'],['fireflies','Светлячки'],['embers','Искры и угольки'],['leaves','Опадающие листья'],['magic','Магические частицы']])select.add(new Option(t(l),v));
    select.value=settings.atmosphere;const row=document.createElement('label');row.className='frameField';row.append(t('Атмосфера'),select);panel.append(row);
    select.onchange=()=>{settings.atmosphere=select.value;if(!editing){screen.sceneAtmospherePending=false;visualSettings(id,screen);}};
    for(const [key,label,min,max] of [['atmosphereIntensity','Интенсивность',0,100],['atmosphereSpeed','Скорость',25,200],['atmosphereVolume','Громкость атмосферы',0,100]]){
      if(id==='controller'&&key!=='atmosphereVolume')continue;const row=document.createElement('label');row.className='frameField';const text=document.createElement('span');const input=document.createElement('input');input.type='range';input.min=min;input.max=max;input.step=key==='atmosphereVolume'?5:25;input.value=settings[key];text.textContent=t(label)+' '+input.value+'%';row.append(text,input);panel.append(row);input.oninput=()=>{settings[key]=Number(input.value);text.textContent=t(label)+' '+input.value+'%';if(!editing)visualSettings(id,screen);};
    }
    const sound=document.createElement('input');sound.type='checkbox';sound.checked=settings.atmosphereSound===true;const soundLabel=document.createElement('label');soundLabel.className='atmosphereToggle';soundLabel.append(sound,t(' Звуки атмосферы'));panel.append(soundLabel);sound.onchange=()=>{settings.atmosphereSound=sound.checked;if(!editing){screen.sceneAtmospherePending=false;visualSettings(id,screen);}};
    const test=document.createElement('button');test.type='button';test.textContent=t('Проверить звук атмосферы');test.onclick=()=>{screen.sceneAtmospherePending=false;visualSettings(id,screen);sendToScreen(id,{type:'TEST_ATMOSPHERE'});};if(!editing)panel.append(test);
    if(!editing&&(screen.sceneAtmospherePending||(typeof groupFor==='function'&&groupFor(id)&&groupTargetIds(screen).some(member=>screens.get(member)?.sceneAtmospherePending)))){const start=document.createElement('button');start.type='button';start.textContent=t('Запустить звуки атмосферы');start.onclick=()=>{screen.sceneAtmospherePending=false;visualSettings(id,screen);renderScreens();};panel.append(start);}
    const status=document.createElement('small');status.dataset.atmosphereStatus=id;status.textContent=window.stagebornUI.status(screen.atmosphereStatus||'Выберите атмосферу');if(!editing)panel.append(status);
    return panel;
  }
  let webDock=null;
  function rectanglesOverlap(a,b){return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;}
  function webDockBounds(node){
    const r=node.getBoundingClientRect();
    const playlist=document.querySelector('#inspectorPlaylist');
    const map=document.querySelector('#battlemapDialog');
    if(document.querySelector('dialog:modal')?.open||map?.open||(!playlist?.hidden&&playlist&&rectanglesOverlap(r,playlist.getBoundingClientRect())))return {x:0,y:0,width:0,height:0};
    return {x:r.left,y:r.top,width:r.width,height:r.height};
  }
  async function closeWebDock(){
    const dock=webDock;if(!dock)return;
    if(screens.has(dock.id)&&!screens.get(dock.id).window?.closed)await window.stagebornWebSource.command(dock.id,'control-close');
    dock.panel.classList.add('closing');
    await Promise.allSettled(dock.panel.getAnimations().map(animation=>animation.finished));
    if(webDock===dock){releaseWebDock(dock.id);renderScreens();}
  }
  function releaseWebDock(id){
    const dock=webDock;if(!dock||dock.id!==id)return;
    webDock=null;dock.observer.disconnect();dock.mutations.disconnect();window.removeEventListener('resize',dock.resize);dock.panel.remove();
  }
  async function toggleWebDock(id,screen){
    if(webDock){const same=webDock.id===id;await closeWebDock();if(same)return;}
    if(battlemapDialog.open)minimizeBattlemap();
    const panel=document.createElement('section');panel.id='webSourceWorkspace';panel.className='webSourceDock';
    const bar=document.createElement('div');bar.className='webDockBar';
    const title=document.createElement('h2');title.textContent='Web Source';
    const minimize=document.createElement('button'),expand=document.createElement('button'),close=document.createElement('button');
    for(const [button,label,symbol] of [[minimize,'Свернуть','−'],[expand,'Развернуть','□'],[close,'Закрыть','×']]){button.type='button';button.title=t(label);button.setAttribute('aria-label',t(label));button.textContent=symbol;}
    const host=document.createElement('div');host.className='webDockHost';bar.append(title,minimize,expand,close);panel.append(bar,host);document.querySelector('.dashboard').append(panel);
    let active=false;
    const resize=()=>{if(active&&webDock?.panel===panel)window.stagebornWebSource.command(id,'control-bounds',null,{bounds:webDockBounds(host)}).catch(console.warn);};
    const observer=new ResizeObserver(resize),mutations=new MutationObserver(resize);
    panel.addEventListener('transitionend',resize);
    webDock={id,panel,observer,mutations,resize};
    const dismiss=()=>closeWebDock().catch(error=>say('Web Source: '+error.message));
    minimize.onclick=close.onclick=dismiss;expand.onclick=()=>{toggleWorkspaceSize(panel,expand);resize();};
    try{
      await Promise.allSettled(panel.getAnimations().map(animation=>animation.finished));
      if(webDock?.panel!==panel||panel.classList.contains('closing'))return;
      await window.stagebornWebSource.command(id,'control',screen.webURL,{bounds:webDockBounds(host)});active=true;
      mutations.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
      observer.observe(host);observer.observe(panel);observer.observe(document.querySelector('.dashboard'));const playlist=document.querySelector('#inspectorPlaylist');if(playlist){mutations.observe(playlist,{attributes:true});observer.observe(playlist);}const map=document.querySelector('#battlemapDialog');if(map)mutations.observe(map,{attributes:true,attributeFilter:['open','class']});window.addEventListener('resize',resize);resize();requestAnimationFrame(()=>requestAnimationFrame(resize));}
    catch(error){observer.disconnect();mutations.disconnect();panel.remove();webDock=null;throw error;}
  }
  function webSourcePanel(id,screen){
    const panel=document.createElement('div');panel.className='webSourceToolbar';
    const iconButton=(label,paths,primary=false)=>{
      const button=document.createElement('button');
      button.type='button';button.className='webSourceIcon'+(primary?' primary webSourceSwitch':'');
      button.title=label;button.setAttribute('aria-label',label);
      button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths+'</svg>';
      return button;
    };
    if(window.stagebornWebSource&&!screen.webBusy&&screen.ready)window.stagebornWebSource.command(id,'status').then(result=>{
      if(screens.get(id)!==screen||screen.webBusy||!panel.isConnected)return;
      if((screen.webMode||'world')!==result.mode){screen.webMode=result.mode;renderScreens();}
    }).catch(()=>{});
    const config=iconButton(t('Источник боевой сцены'),'<path d="M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2"/>');
    const localMap=!!screen.battlemap||battlemapEdit?.id===id;
    const battle=screen.webMode==='battle'||(localMap&&screen.battlemapWorld===false);
    const selectedSource=screen.battleSource||(localMap||!screen.webURL||!window.stagebornWebSource?'local':'web');

    const toggle=iconButton(battle?t('Бой → Мир'):t('Мир → Бой'),!battle?'<g transform="scale(.5)"><circle cx="24" cy="24" r="16" stroke-width="1.8"/><path d="M12 12 24 19 36 12 29 24 36 36 24 29 12 36 19 24Z" stroke-width="1.8"/><path d="M24 2 29 19 46 24 29 29 24 46 19 29 2 24 19 19Z" stroke-width="2.2"/><path d="M24 2 24 24 19 19ZM46 24 24 24 29 19ZM24 46 24 24 29 29ZM2 24 24 24 19 29Z" fill="currentColor" stroke="none"/></g>':'<g transform="scale(.5)" stroke-width="1.5" stroke-linecap="butt"><g transform="translate(24 24) rotate(-43)"><path d="M0 -18 L3.2 -11 L2.2 5 L-2.2 5 L-3.2 -11 Z" fill="var(--burgundy)"/><path d="M0 -13 V4" fill="none" stroke-width=".9"/><path d="M-6 5 Q0 7 6 5 L6 8 Q0 10 -6 8 Z" fill="currentColor"/><rect x="-1.6" y="9" width="3.2" height="7" rx="1" fill="var(--burgundy)"/><circle cx="0" cy="18" r="2.3" fill="currentColor"/></g><g transform="translate(24 24) rotate(43)"><path d="M0 -18 L3.2 -11 L2.2 5 L-2.2 5 L-3.2 -11 Z" fill="var(--burgundy)"/><path d="M0 -13 V4" fill="none" stroke-width=".9"/><path d="M-6 5 Q0 7 6 5 L6 8 Q0 10 -6 8 Z" fill="currentColor"/><rect x="-1.6" y="9" width="3.2" height="7" rx="1" fill="var(--burgundy)"/><circle cx="0" cy="18" r="2.3" fill="currentColor"/></g></g>',true);
    toggle.disabled=!screen.ready||!!screen.webBusy||!!battlemapCommands?.has(id)||(!battle&&selectedSource==='web'&&!screen.webURL);
    config.disabled=!!screen.webBusy;
    config.onclick=()=>{
      const source=document.createElement('fieldset');source.className='battleSourceChoices';source.setAttribute('aria-label',t('Источник боевой сцены'));
      const choices=[];
      for(const [value,label] of [['local',t('Локальная карта')],...(window.stagebornWebSource?[['web','Web Source']]:[])]){const option=document.createElement('label');const radio=document.createElement('input');radio.type='radio';radio.name='battleSource';radio.value=value;radio.checked=value===selectedSource;option.append(radio,document.createTextNode(label));source.append(option);choices.push(radio);}
      source.disabled=battle||!!screen.webBusy;
      const sourceValue=()=>choices.find(r=>r.checked)?.value||'local';
      const dialog=document.createElement('dialog');dialog.className='battleSourceDialog';
      const heading=document.createElement('h2');heading.textContent=t('Источник боевой сцены');
      const address=document.createElement('input');address.type='url';address.value=screen.webURL||'';address.placeholder='https://…';address.disabled=battle;
      const label=document.createElement('label');label.textContent=t('Адрес веб-клиента (HTTP/HTTPS):');label.append(address);
      const retry=iconButton(t('Переподключить Web Source'),'<g transform="scale(.5)" stroke-width="3"><path d="M37 16 A15 15 0 0 0 11 15 M37 7 V16 H28 M11 32 A15 15 0 0 0 37 33 M11 41 V32 H20"/></g>');
      const row=document.createElement('div');row.className='battleSourceAddress';row.append(label,retry);
      const status=document.createElement('p');status.setAttribute('role','status');
      const actions=document.createElement('div');actions.className='dialogActions';
      const save=document.createElement('button');save.textContent=t('Сохранить');
      const close=document.createElement('button');close.textContent=t('Закрыть');close.onclick=()=>dialog.close();
      function validate(){
        if(sourceValue()!=='web')return true;
        try{const u=new URL(address.value);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.port==='8765')throw Error();address.value=u.href;return true;}
        catch{status.textContent=t('Недопустимый адрес Web Source');return false;}
      }
      function sync(){const web=sourceValue()==='web';address.disabled=!web||!!screen.webBusy||battle;retry.disabled=!web||!!screen.webBusy||!screen.ready||!address.value.trim()||(battle&&screen.webMode!=='battle');}
      function apply(){if(screens.get(id)!==screen||!validate())return false;screen.battleSource=sourceValue();if(sourceValue()==='web')screen.webURL=address.value;return true;}
      source.onchange=sync;address.oninput=sync;
      save.onclick=async()=>{if(!validate())return;try{if(webDock?.id===id)await closeWebDock();if(!apply())return;dialog.close();renderScreens();}catch(e){status.textContent='Web Source: '+e.message;}};
      retry.onclick=async()=>{
        if(screen.webBusy||!apply())return;
        const mode=screen.webMode==='battle'?'battle':'prepare';screen.webBusy=true;source.disabled=true;address.disabled=true;save.disabled=true;close.disabled=true;sync();
        try{if(webDock?.id===id)await closeWebDock();await window.stagebornWebSource.command(id,'reset');await window.stagebornWebSource.command(id,mode,screen.webURL,{transition:screen.visualSettings?.transition,duration:screen.visualSettings?.duration});screen.webMode=mode==='battle'?'battle':'world';status.textContent=t('Web Source подключён');}
        catch(e){screen.webMode='world';status.textContent='Web Source: '+e.message;}
        finally{screen.webBusy=false;source.disabled=screen.webMode==='battle'||(localMap&&!screen.battlemapWorld);address.disabled=source.disabled;save.disabled=false;close.disabled=false;sync();renderScreens();}
      };
      dialog.addEventListener('cancel',e=>{if(screen.webBusy)e.preventDefault();});
      dialog.addEventListener('close',()=>dialog.remove(),{once:true});
      actions.append(close,save);dialog.append(heading,source,row,status,actions);document.body.append(dialog);sync();dialog.showModal();
    };
    toggle.onclick=async()=>{
      if(screen.webBusy||screens.get(id)!==screen)return;
      if(screen.webMode!=='battle'&&(battle||selectedSource==='local')){if(battle||battlemapEdit?.id===id)switchLocalBattlemapWorld(id,screen);else if(selectedMapId)launchPreparedBattlemap(id,screen,selectedMapId);else if(localMap)switchLocalBattlemapWorld(id,screen);else editBattlemap(null,null,null,id,true);return;}
      screen.webBusy=true;renderScreens();
      const mode=screen.webMode==='battle'?'world':'battle';
      try{if(webDock?.id===id)await closeWebDock();await window.stagebornWebSource.command(id,mode,screen.webURL,{transition:screen.visualSettings?.transition,duration:screen.visualSettings?.duration});screen.webMode=mode;say(getScreenName(id)+': '+(mode==='battle'?t('Бой'):t('Мир')));}
      catch(e){try{screen.webMode=(await window.stagebornWebSource.command(id,'status')).mode;}catch{screen.webMode='world';}say('Web Source: '+e.message);}
      finally{screen.webBusy=false;renderScreens();}
    };
    const control=iconButton(t(selectedSource==='local'?'Карта боя':'Управление Web Source'),'<rect x="3" y="3" width="18" height="13" rx="2"/><path d="M12 16v5M8 21h8"/>');
    if(selectedSource==='local'){control.dataset.battlemapControl=id;control.setAttribute('aria-controls','battlemapDialog');control.setAttribute('aria-expanded',String(battlemapDialog.open&&battlemapEdit?.id===id));}
    control.disabled=!screen.ready||!!screen.webBusy||(selectedSource==='web'&&!screen.webURL)||(selectedSource==='local'&&screen.webMode==='battle');
    control.onclick=async()=>{
      if(screen.webBusy||screens.get(id)!==screen)return;
      if(selectedSource==='local'){try{await closeWebDock();toggleLocalBattlemapEditor(id);}catch(e){say('Web Source: '+e.message);}return;}
      screen.webBusy=true;renderScreens();
      try{await toggleWebDock(id,screen);}
      catch(e){say('Web Source: '+e.message);}
      finally{screen.webBusy=false;renderScreens();}
    };
    panel.append(toggle,config,control);return panel;
  }
  let inspectorTab='visual';
  const inspectorCollapseKey='stageborn.inspector.collapsed.v1';
  let inspectorCollapsed=false;
  try{inspectorCollapsed=localStorage.getItem(inspectorCollapseKey)==='true';}catch(_){}
  function applyInspectorCollapse(){
    const controller=activeScreenId==='controller', available=!!getActiveScreen()&&!controller;
    const collapsed=available&&inspectorCollapsed;
    const button=document.querySelector('#toggleInspector');
    document.querySelector('#inspectorHeading').hidden=controller;
    button.hidden=!available;
    button.setAttribute('aria-expanded',String(!collapsed));
    button.title=button.getAttribute('aria-expanded')==='true'?t('Свернуть свойства экрана'):t('Развернуть свойства экрана');
    button.setAttribute('aria-label',button.title);
    document.querySelector('#currentMaterial').hidden=controller;
    document.querySelector('#inspectorTabs').hidden=!available||collapsed;
    document.querySelector('#inspectorSettings').hidden=controller||collapsed;
    document.querySelector('.inspector').classList.toggle('propertiesCollapsed',collapsed);
  }
  document.querySelector('#toggleInspector').addEventListener('click',()=>{
    inspectorCollapsed=!inspectorCollapsed;
    try{localStorage.setItem(inspectorCollapseKey,String(inspectorCollapsed));}catch(_){}
    applyInspectorCollapse();
  });
  const mixerCollapseKey='stageborn.mixer.collapsed.v1';
  let mixerCollapsed=true;
  try{mixerCollapsed=localStorage.getItem(mixerCollapseKey)!=='false';}catch(_){}
  function applyMixerCollapse(){
    const panel=document.querySelector('#mixerPanel'),button=document.querySelector('#toggleMixer');
    panel.classList.toggle('mixerCollapsed',mixerCollapsed);
    document.querySelector('#mixerDock').hidden=mixerCollapsed;
    button.setAttribute('aria-expanded',String(!mixerCollapsed));
    button.title=t(mixerCollapsed?'Развернуть микшер':'Свернуть микшер');
    button.setAttribute('aria-label',button.title);
  }
  document.querySelector('#toggleMixer').addEventListener('click',()=>{
    mixerCollapsed=!mixerCollapsed;
    try{localStorage.setItem(mixerCollapseKey,String(mixerCollapsed));}catch(_){}
    applyMixerCollapse();
  });
  applyMixerCollapse();
  function showInspectorTab(){
    document.querySelectorAll('#inspectorTabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===inspectorTab)));
    document.querySelectorAll('#inspectorSettings > [data-tab]').forEach(el=>el.hidden=el.dataset.tab!==inspectorTab);
    
  }
  document.querySelector('#inspectorTabs').addEventListener('click',e=>{const b=e.target.closest('button[data-tab]');if(b){inspectorTab=b.dataset.tab;showInspectorTab();}});
  function updateCurrentMaterial(){const screen=getActiveScreen();document.querySelector('#currentMaterial').textContent=screen?.battlemap?.doc.name||screen?.visualFile?.name||t('Нет визуального материала');}
  function renderScreens() {
    if(typeof syncGroupSelection==='function')syncGroupSelection();
    for(const id of selectedScreenIds)if(!screens.has(id)||screens.get(id).window?.closed)selectedScreenIds.delete(id);
    if(!(typeof groupFor==='function'&&groupFor(activeScreenId))&&!selectedScreenIds.has(activeScreenId)&&activeScreenId!=='controller')activeScreenId=selectedScreenIds.values().next().value||'controller';
    renderEffectsForScreen(activeScreenId);
    const inspector=document.querySelector('#inspectorSettings');inspector.replaceChildren();const webDock=document.querySelector('#webSourceDock');webDock.replaceChildren();webDock.hidden=true;document.querySelector("#mixerDock").replaceChildren();
    document.querySelector('#inspectorTitle').textContent=getActiveScreen()?getScreenName(activeScreenId):t('Настройки экрана');updateCurrentMaterial();
    const isController=activeScreenId==='controller';
    applyInspectorCollapse();applyMixerCollapse();
    document.querySelector('#soundboard').classList.toggle('controllerSounds',isController);
    showInspectorTab();
    if(!getActiveScreen())inspector.textContent=t('Выберите или добавьте экран.');
    screenSelector.replaceChildren();

    if (screens.size === 0) {
      const message = document.createElement('div');
      message.className = 'noScreens';
      message.textContent = t('Нет открытых экранов');
      screenSelector.append(message);
      updateButtons();
      return;
    }

    for (const [screenId, screen] of screens) {
      if(screenId==='controller'){
        const card=document.createElement('div');card.className='screenCard controllerCard connected';card.classList.toggle('active',activeScreenId===screenId);const b=document.createElement('button');b.type='button';b.className='screenSelect';b.setAttribute('aria-pressed',String(activeScreenId===screenId));b.title=t('Выбрать Пульт');const title=document.createElement('span');title.className='screenTitle';title.textContent=t('Пульт');const status=document.createElement('span');status.className='screenConnection';status.textContent=t('Локальный звук');b.append(title,status);b.onclick=()=>selectScreen(screenId);const heading=document.createElement('div');heading.className='screenHeading';heading.append(b);card.append(heading);screenSelector.prepend(card);
        if(activeScreenId===screenId){document.querySelector('#mixerDock').append(renderAudioPanel(screenId,screen));showInspectorTab();}continue;
      }
      const card = document.createElement('div');
      card.className = 'screenCard';
      card.dataset.dropScreen=screenId;

      const active = screenId === activeScreenId;
      card.classList.toggle('active', active);
      card.classList.toggle('multiSelected',selectedScreenIds.has(screenId)&&!active);
      card.classList.toggle('connected', screen.ready);

      const selectButton = document.createElement('button');
      selectButton.type = 'button';
      selectButton.className = 'screenSelect';
      selectButton.setAttribute('aria-pressed', String(selectedScreenIds.has(screenId)));
      
      selectButton.title=t('Выбрать экран');

      const title = document.createElement('span');
      title.className = 'screenTitle';
      title.textContent = getScreenName(screenId);

      const connection = document.createElement('span');
      connection.className = 'screenConnection';
      connection.textContent = screen.ready
        ? t('Подключён')
        : screen.everReady ? t('Соединение потеряно') : t('Ожидание подключения');
      if(screen.remote && screen.ready && screen.audioGate) connection.textContent += ' · '+t(screen.audioGate);

      const statusText = getScreenName(screenId)+ '\n' + connection.textContent;
      const dot = document.createElement('span');
      dot.className = 'screenStatusDot ' + (screen.ready ? 'online' : screen.everReady ? 'offline' : 'waiting');
      dot.setAttribute('aria-hidden','true');
      card.title = statusText;
      selectButton.title = statusText;
      selectButton.setAttribute('aria-label', statusText);
      attachScreenPreview(selectButton,screen);
      selectButton.append(dot, title);

      selectButton.addEventListener('click', event => {
        pruneClosedScreens();
        if (!screens.has(screenId)) return;

        selectScreen(screenId,event);
      });

      const actions = document.createElement('div');
      actions.className = 'screenActions';

      const renameButton = document.createElement('button');
      renameButton.type = 'button';
      renameButton.className = 'screenAction renameScreen';
      renameButton.textContent = '✎';
      renameButton.title = t('Переименовать экран');
      renameButton.setAttribute('aria-label', t('Переименовать экран'));
      renameButton.addEventListener('click', event => {
        event.stopPropagation();
        renameScreen(screenId);
      });

      const closeButton = document.createElement('button');
      closeButton.type = 'button';
      closeButton.className = 'screenAction closeScreen';
      closeButton.textContent = '×';
      closeButton.title = t('Закрыть экран');
      closeButton.setAttribute('aria-label', t('Закрыть экран'));
      closeButton.addEventListener('click', event => {
        event.stopPropagation();
        closeScreen(screenId);
      });

      actions.append(closeButton);
      if(screen.remote){const link=document.createElement('button');link.type='button';link.className='screenAction screenLink';link.title=t('Показать ссылки подключения');link.setAttribute('aria-label',link.title);link.innerHTML='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2"/></svg>';link.onclick=e=>{e.stopPropagation();showNetworkLinks(screenId).catch(e=>say(e.message));};actions.append(link);}
      actions.append(renameButton);
      const heading = document.createElement("div"); heading.className="screenHeading"; heading.append(selectButton, actions);
      const frameLabel=framePanel(screenId,screen);
      card.append(heading);
      if(active){
        const visual=visualPanel(screenId,screen), atmosphere=atmospherePanel(screenId,screen), audio=renderAudioPanel(screenId,screen);
        for(const [el,tab] of [[frameLabel,'visual'],[visual,'visual'],[atmosphere,'atmosphere'],[profileButtons(screenId,screen),'visual'],[profileButtons(screenId,screen),'atmosphere']]){el.dataset.tab=tab;inspector.append(el);}
        if(!screen.remote){webDock.append(webSourcePanel(screenId,screen));webDock.hidden=false;}
        document.querySelector("#mixerDock").append(audio);visual.open=true; atmosphere.open=true;
        showInspectorTab();
      }
      screenSelector.append(card);
    }

    if(typeof arrangeScreenGroups==='function'){
      arrangeScreenGroups();
      const group=groupFor(activeScreenId);
      if(group){
        const visual=visualPanel(group.id,group),atmosphere=atmospherePanel(group.id,group);
        const frame=framePanel(group.id,group);frame.dataset.tab='visual';inspector.append(frame);
        atmosphere.dataset.tab='atmosphere';atmosphere.open=true;inspector.append(atmosphere);
        visual.dataset.tab='visual';visual.open=true;inspector.append(visual);
        document.querySelector('#mixerDock').append(renderAudioPanel(group.id,group));showInspectorTab();
      }
    }
    updateButtons();
  }

  function selectScreen(screenId,event={}) {
    if(typeof groupFor==='function'&&groupFor(screenId))return selectGroup(groupFor(screenId));
    const screen = screens.get(screenId);
    if (!screen) return;

    const next=screenSelection((typeof orderedScreenIds==='function'?orderedScreenIds():[...screens.keys()]).filter(id=>id!=='controller'&&!screens.get(id)?.window?.closed),selectedScreenIds,screenAnchor,screenId,event);
    selectedScreenIds.clear();for(const id of next.ids)selectedScreenIds.add(id);
    screenAnchor=next.anchor;activeScreenId=next.active;
    selectMusicTarget(activeScreenId);
    if(screenId!=='controller')inspectorTab='visual';

    renderScreens();
    renderPlaylist();

    if(selectedScreenIds.size>1){say(t('Выбрано экранов: ')+selectedScreenIds.size);return;}
    if(!selectedScreenIds.size&&screenId!=='controller'){say('Экраны не выбраны.');return;}
    if (screen.ready) {
      say(getScreenName(screenId) + t(' выбран для отправки.'));
    } else {
      say(getScreenName(screenId) + t(' выбран. Ожидаем подключения.'));
    }
  }

  async function renameScreen(screenId) {
    if(typeof groupFor==='function'&&groupFor(screenId))return selectGroup(groupFor(screenId));
    const screen = screens.get(screenId);
    if (!screen) return;

    const oldName = getScreenName(screenId);
    const newName = await askDialog('Новое название экрана:', oldName,'Сохранить');

    if (newName === null) return;

    const trimmedName = newName.trim();

    if (!trimmedName) {
      say('Название экрана не может быть пустым.');
      return;
    }

    screen.name = trimmedName;

    sendToScreen(screenId, {
      type: 'RENAME_SCREEN',
      name: trimmedName
    });

    renderScreens();
    renderPlaylist();
    say(t('Экран переименован: ') + trimmedName);
  }

  async function closeScreen(screenId) {
    if(typeof groupFor==='function'&&groupFor(screenId))return selectGroup(groupFor(screenId));
    const screen = screens.get(screenId);
    if (!screen) return;

    const name = getScreenName(screenId);
    if (!await askDialog(t('Закрыть «') + name + t('»?'),null,'Закрыть')) return;

    const closing = screen.window && !screen.window.closed
      ? closeScreenWindow(screen)
      : Promise.resolve();

    releaseScreenState(screenId);
    screens.delete(screenId);
    renderScreens();
    renderPlaylist();
    say(name + t(' закрыт.'));

    // Network screens close asynchronously; do not leak rejected close requests.
    closing.catch(error => say(t('Экран удалён из списка, но отключение не подтверждено: ') + error.message));
  }

