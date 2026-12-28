  /* Закрываем дочерние окна только после подтверждённого ухода с пульта. */
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    for (const screen of screens.values()) {
      if (!screen.window || screen.window.closed) continue;
      closeScreenWindow(screen).catch(error => {
        console.warn('Не удалось закрыть экран:', error);
      });
    }
  });

  /* Открытие нового экрана */

  // Routing IDs remain unique even while a removed window is shutting down.
  function freeDisplayNumber(){
    const used=new Set();
    for(const screen of screens.values()){
      used.add(screen.displayNumber);
      const match=/^(?:Экран|Сетевой экран|Screen|Network screen) (\d+)$/i.exec(screen.name);
      if(match)used.add(Number(match[1]));
    }
    let number=1;
    while(used.has(number))number++;
    return number;
  }

  function openScreen(saved = null) {
    const screenId = 'screen-' + nextScreenNumber++;
    const displayNumber=freeDisplayNumber();
    const url = new URL('/screen.html', location.origin);
    url.searchParams.set('number',displayNumber);
    url.searchParams.set('id', screenId);url.searchParams.set('v','stageborn-foundation-8');
    const win = window.open(url.toString(), 'stageborn-' + screenId, 'popup=yes,width=960,height=540,resizable=yes');
    if (!win) return null;
    const screen = {displayNumber,window:win, ready:false, name:saved?.name || null,
      frameId:saved?.frameId || 'original', playlist:[], shuffleBag:[], playlistMode:['shuffle','sequence','single'].includes(saved?.playlistMode)?saved.playlistMode:'shuffle',
      currentTrackId:null, playing:false, paused:false, settingsExpanded:false, atmosphereExpanded:false, visualExpanded:false, visualSettings:{...visualDefaults}};
    if (saved) {
      screen.audioSettings = {...saved.audio};
      screen.visualSettings = {...visualDefaults,...saved.visualSettings};
      screen.visualFile = saved.visual;
      if(saved.battlemap)screen.battlemap=saved.battlemap;
      screen.restoring = true;screen.sceneAtmospherePending=!!saved.sceneAtmospherePending;screen.sceneVisualPending=!!saved.sceneVisualPending;
      // Restore configuration, not a live external page. Explicitly select Battle.
      if(window.stagebornWebSource&&typeof saved.webSource?.url==='string'){
        try{const u=new URL(saved.webSource.url);if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&u.port!=='8765')screen.webURL=u.href;}catch{}
      }
      screen.playlist = saved.tracks.map(file => ({id:nextTrackId++,file,name:file.name}));
    }
    screens.set(screenId,screen);
    selectScreen(screenId);
    return screenId;
  }
  async function showNetworkLinks(id){
    const screen=screens.get(id);if(!screen?.remote)return;
    const n=window.stagebornNetwork;
    const info=await n.request(n.endpoint('/network/addresses',screen.remote.token));
    if(screens.get(id)!==screen)return;
    if(document.querySelector('dialog.networkDialog[open]'))return;
      const dlg=document.createElement('dialog');dlg.className='networkDialog';
      const title=document.createElement('h2');title.textContent=t('Подключение: ')+getScreenName(id);
      const label=document.createElement('p');label.textContent=t('Выбери адрес интерфейса, доступного другому устройству. Не передавай ссылку посторонним.');
      const feedback=document.createElement('p');feedback.setAttribute('role','status');feedback.hidden=true;
      const fields=[],editButtons=[];
      let editing=false;
      const report=message=>{feedback.hidden=!message;feedback.textContent=message;};
      async function editAddress(){
        if(editing||screens.get(id)!==screen||screen.remote.closed)return;
        editing=true;editButtons.forEach(button=>button.disabled=true);report('');
        try{
          const entered=await askDialog('Адрес сетевого экрана (после /s/)',screen.remote.alias,'Сохранить');
          if(entered===null||screens.get(id)!==screen||screen.remote.closed)return;
          const alias=normalizeNetworkAlias(entered);
          if(!alias)return report(t('Адрес: 1–20 латинских букв, цифр или дефисов.'));
          if(alias===screen.remote.alias)return;
          if([...screens.values()].some(other=>other!==screen&&other.remote?.alias===alias&&!other.remote.closed))return report(t('Этот адрес сетевого экрана уже занят.'));
          const result=await n.request(n.endpoint('/network/alias',screen.remote.token),{alias});
          if(screens.get(id)!==screen||screen.remote.closed)return;
          screen.remote.alias=result.alias;
          for(const {field,copy} of fields){
            const url=new URL(field.value);url.pathname='/s/'+result.alias;field.value=url.href;copy.textContent=t('Копировать');
          }
          report(t('Адрес изменён. Открытые экраны продолжают работать. Для нового подключения используй новый адрес.'));
        }catch(error){report(t('Сетевой экран недоступен: ')+error.message);}
        finally{editing=false;editButtons.forEach(button=>button.disabled=false);}
      }
      dlg.append(title,label,feedback);
      for(const entry of info.addresses){
        const card=document.createElement('section');card.className='networkAddress';
        const heading=document.createElement('strong');heading.textContent=t(entry.label);
        const detail=document.createElement('small');detail.textContent=entry.name+' · '+entry.ip;
        const row=document.createElement('div');row.className='networkAddressRow';
        const field=document.createElement('input');field.type='text';field.readOnly=true;field.value=entry.url;field.setAttribute('aria-label',t('Ссылка: ')+entry.name);
        const inputWrap=document.createElement('div');inputWrap.className='networkAddressInput';
        const edit=document.createElement('button');edit.type='button';edit.className='networkAliasEdit';edit.title=t('Изменить адрес');edit.setAttribute('aria-label',edit.title);
        edit.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5 4 4M4 20l4-1 12-12-4-4L4 15z"/></svg>';
        edit.onclick=editAddress;editButtons.push(edit);inputWrap.append(field,edit);
        const copy=document.createElement('button');copy.textContent=t('Копировать');fields.push({field,copy});
        copy.onclick=async()=>{try{await navigator.clipboard.writeText(field.value);copy.textContent=t('Скопировано');}catch(e){field.select();try{copy.textContent=document.execCommand('copy')?t('Скопировано'):'Ctrl+C';}catch(_){copy.textContent='Ctrl+C';}}};
        const qr=document.createElement('button');qr.className='networkQrButton';qr.title=t('Показать QR-код');qr.setAttribute('aria-label',qr.title);qr.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h3v3h3v3h-6zM12 3v6M3 12h6M12 12h9M12 15v6"/></svg>';qr.onclick=async()=>{try{const url=field.value;const result=await n.request('/network/qr',{url});if(field.value!==url||!dlg.open)return;const q=document.createElement('dialog');q.className='networkDialog qrDialog';const h=document.createElement('h2');h.textContent=getScreenName(id);const img=document.createElement('img');img.src=result.image;img.alt=t('QR-код подключения');const close=document.createElement('button');close.textContent=t('Закрыть');close.onclick=()=>q.close();q.append(h,img,close);document.body.append(q);q.onclose=()=>q.remove();q.onclick=e=>{if(e.target===q){const r=q.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)q.close();}};q.showModal();}catch(e){say('QR: '+e.message);}};row.append(inputWrap,copy,qr);card.append(heading,detail,row);dlg.append(card);
      }
      if(!info.addresses.length){const empty=document.createElement('p');empty.textContent=t('Нет доступных сетевых IPv4-адресов.');dlg.append(empty);}
      const close=document.createElement('button');close.textContent=t('Закрыть');close.onclick=()=>dlg.close();dlg.append(close);document.body.append(dlg);dlg.addEventListener('close',()=>dlg.remove());dlg.showModal();
  }
  async function openNetwork(saved=null){
    const n=window.stagebornNetwork,id='screen-'+nextScreenNumber++;
    const info=await n.request('/network/create',{id,token:saved?.token,alias:saved?.alias});
    n.invalidate(info.token);
    const remote={token:info.token,alias:info.alias,queue:Promise.resolve(),closed:false};
    const win={closed:false,async close(){this.closed=true;remote.stop?.();n.invalidate(remote.token);await n.request(n.endpoint('/network/close',remote.token),{});}};
    screens.set(id,{displayNumber:freeDisplayNumber(),window:win,remote,ready:false,name:saved?.name||null,frameId:saved?.frameId||'original',playlist:(saved?.tracks||[]).map(file=>({id:nextTrackId++,file,name:file.name})),shuffleBag:[],playlistMode:saved?.playlistMode||'shuffle',currentTrackId:null,playing:false,paused:false,visualFile:saved?.visual||null,audioSettings:saved?.audio,sceneAtmospherePending:!!saved?.sceneAtmospherePending,sceneVisualPending:!!saved?.sceneVisualPending,visualSettings:{...visualDefaults,...saved?.visualSettings}});
    remote.stop=n.poll('/network/poll',remote.token,handleMessage,e=>say(e.message));selectScreen(id);return id;
  }
  function nextNetworkAlias(){
    const used=new Set([...screens.values()].map(screen=>screen.remote?.alias));
    let i=1;while(used.has('screen-'+i))i++;return 'screen-'+i;
  }
  function normalizeNetworkAlias(value){
    let alias=value.trim().toLowerCase();
    if(alias.startsWith('http://')){
      try{const u=new URL(alias);if(u.port!=='8766'||u.username||u.password||u.search||u.hash||!u.pathname.startsWith('/s/'))return null;alias=u.pathname.slice(3);}catch{return null;}
    }
    return /^[a-z0-9](?:[a-z0-9-]{0,18}[a-z0-9])?$/.test(alias)?alias:null;
  }
  async function createNamedNetworkScreen(){
    const initial=nextNetworkAlias();
    const entered=await askDialog('Адрес сетевого экрана (после /s/)',initial,'Создать');
    if(entered===null)return;
    const alias=normalizeNetworkAlias(entered);
    if(!alias)return say(t('Адрес: 1–20 латинских букв, цифр или дефисов.'));
    if([...screens.values()].some(s=>s.remote?.alias===alias&&!s.remote.closed))return say(t('Этот адрес сетевого экрана уже занят.'));
    try{await showNetworkLinks(await openNetwork({alias}));}catch(e){say(t('Сетевой экран недоступен: ')+e.message);}
  }
  async function approveNetworkConnection(id,screen,data){
    if(!screen.remote||!/^[-_A-Za-z0-9]{24}$/.test(data.requestId)||data.alias!==screen.remote.alias)return;
    const approved=!!await askDialog(t('Разрешить подключение к сетевому экрану?')+'\n'+getScreenName(id)+' · '+String(data.ip||'').slice(0,80),null,'Разрешить');
    if(screens.get(id)!==screen||screen.remote.closed||data.alias!==screen.remote.alias)return;
    const n=window.stagebornNetwork;
    try{await n.request(n.endpoint('/network/pair',screen.remote.token),{requestId:data.requestId,approved});}
    catch(error){say(t('Запрос подключения истёк или недоступен.')+' '+error.message);}
  }
  document.querySelector('#openNetwork').onclick=createNamedNetworkScreen;
  document.querySelector('#openScreen').onclick = () => {
    if (!openScreen()) say('Разреши всплывающие окна для Stageborn.');
  };

