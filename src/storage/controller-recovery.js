  // Only library keys go into snapshots. The recovery slot never replaces a named save.
  const recoveryKey='stageborn.recovery.v1';
  let sessionBaseline,loadedSessionId=null,exitPending=false,recoveryPending=false;
  function sessionName(date=new Date()){
    const two=n=>String(n).padStart(2,'0');
    return 'Сессия_'+date.getFullYear()+'-'+two(date.getMonth()+1)+'-'+two(date.getDate())+
      '_'+[date.getHours(),date.getMinutes(),date.getSeconds()].map(two).join('-');
  }
  function resolveEffectPads(saved,lookup,missing){
    const pads=[];
    for(const pad of Array.isArray(saved)?saved:[]){
      const file=lookup.get(pad?.file);
      if(!file||!isAudio(file)){missing();continue;}
      if(file.missing)missing();
      pads.push({file,id:'effect-'+(++effectSerial),name:String(pad.name||file.name),
        icon:effectIcons.includes(pad.icon)?pad.icon:effectIcons[0],loop:!!pad.loop,
        volume:Number.isFinite(pad.volume)?Math.max(0,Math.min(100,pad.volume)):80});
    }
    return pads;
  }
  function restoreSessionEffects(item,opened,lookup,missing,append=false){
    function restore(id,saved){
      effects.set(id,resolveEffectPads(saved?.effects,lookup,missing));
      activeEffects.delete(id);effectPages.delete(id);
    }
    if(!append)restore('controller',item.controller);
    opened.forEach((id,i)=>restore(id,item.screens[i]));
  }
  function rememberSession(item,baseline=JSON.stringify(captureSession())){
    loadedSessionId=item.id;
    sessionBaseline=baseline;
    renderSessions(item.id);
    try{localStorage.setItem(recoveryKey,JSON.stringify({id:item.id}));}
    catch{say(t('Не удалось сохранить резервную копию.'));}
  }
  function forgetSession(id){
    if(loadedSessionId!==id)return;
    loadedSessionId=null;sessionBaseline=null;
    const saved=readRecovery();
    if(saved?.id===id&&!saved.draft)localStorage.removeItem(recoveryKey);
  }
  function readRecovery(){
    try{
      const raw=localStorage.getItem(recoveryKey);
      if(!raw)return null;
      const record=JSON.parse(raw);
      if(!record||typeof record!=='object')throw Error();
      if(record.draft){
        const item=record.draft;
        if(typeof item.name!=='string'||!Array.isArray(item.controller?.tracks)||
          !Array.isArray(item.screens)||!item.screens.every(s=>Array.isArray(s?.tracks)))throw Error();
      }
      return record;
    }catch{say(t('Не удалось прочитать автосохранение.'));return null;}
  }
  function autosaveSession(){
    if(!libraryReady||pendingWrites||sessionRestoring||exitPending||recoveryPending)return;
    try{
      const state=captureSession();
      if(JSON.stringify(state)===sessionBaseline){
        const prior=readRecovery();
        if(prior?.draft&&prior.draft.owner===recoveryOwner)discardDraft();
        return;
      }
      if(state.missing)throw Error('missing media');
      const draft={...state,name:sessionName(),owner:recoveryOwner};
      localStorage.setItem(recoveryKey,JSON.stringify({id:loadedSessionId,draft}));
    }catch{say(t('Не удалось сохранить резервную копию.'));}
  }
  const recoveryOwner=crypto.randomUUID();
  function discardDraft(){
    if(loadedSessionId)localStorage.setItem(recoveryKey,JSON.stringify({id:loadedSessionId}));
    else localStorage.removeItem(recoveryKey);
  }
  async function offerSessionRecovery(){
    if(!libraryReady)return;
    const record=readRecovery();
    const item=record?.draft||sessions.find(s=>s.id===record?.id)||sessions.at(-1);
    if(!item||sessionRestoring||JSON.stringify(captureSession())!==sessionBaseline)return;
    recoveryPending=true;
    try{
      const label=(record?.draft?t('Автосохранение')+' · ':'')+item.name;
      if(!await askDialog(t('Восстановить сессию?')+'\n'+label,null,'Восстановить'))return;
      if(record?.draft){
        if(await restoreSession({...item,id:record.id},true)){
          loadedSessionId=record.id;
          renderSessions(loadedSessionId);
          sessionBaseline=null;return true;
        }
      }else return await restoreSession(item);
    }finally{recoveryPending=false;}
  }
  function exitChoice(){
    return new Promise(resolve=>{
      const d=document.createElement('dialog');
      d.className='sessionExit';
      d.innerHTML='<form method="dialog"><h2></h2><select></select><input maxlength="120" required><div class="dialogActions"><button value="cancel" formnovalidate></button><button value="discard" formnovalidate></button><button value="save" class="primary"></button></div></form>';
      const select=d.querySelector('select'),input=d.querySelector('input');
      d.querySelector('h2').textContent=t('Сохранить изменения сессии?');
      select.setAttribute('aria-label',t('Выбрать сессию'));
      input.setAttribute('aria-label',t('Имя сессии'));
      select.add(new Option(t('Новая сессия'),''));
      for(const item of sessions)select.add(new Option(item.name,item.id));
      if(loadedSessionId)select.value=loadedSessionId;
      input.value=sessionName();
      select.onchange=()=>{input.hidden=input.disabled=!!select.value;};
      select.onchange();
      for(const [value,label] of [['save','Сохранить'],['discard','Закрыть без сохранения'],['cancel','Отмена']]){
        d.querySelector('[value='+value+']').textContent=t(label);
      }
      d.onclose=()=>{
        const choice={action:d.returnValue,id:select.value,name:input.value.trim()};
        d.remove();resolve(choice);
      };
      document.body.append(d);d.showModal();
      if(!input.hidden)input.select();
      input.addEventListener('keydown',e=>{
        if(e.key==='Enter'){e.preventDefault();d.querySelector('[value=save]').click();}
      });
    });
  }
  async function requestSessionExit(){
    if(exitPending||sessionRestoring||recoveryPending)return;
    if(pendingWrites)return say(t('Дождись готовности медиатеки.'));
    exitPending=true;
    try{
      if(battlemapEdit&&!await confirmBattlemapClose(battlemapEdit))return;
      if(JSON.stringify(captureSession())!==sessionBaseline){
        const choice=await exitChoice();
        if(choice.action==='save'){
          if(!libraryReady||pendingWrites)return say(t('Дождись готовности медиатеки.'));
          const existing=sessions.find(item=>item.id===choice.id);
          if(existing&&!await askDialog(t('Перезаписать сессию?')+' '+existing.name,null,'Сохранить'))return;
          const name=existing?.name||choice.name;
          if(!name||!await storeSession(existing?.id||crypto.randomUUID(),name))return;
        }else if(choice.action==='discard'){
          const record=readRecovery();
          if(loadedSessionId||record?.draft?.owner===recoveryOwner||sessionBaseline===null)discardDraft();
        }
        else return;
      }else if(!await askDialog('Закрыть Stageborn и завершить трансляции?',null,'Закрыть'))return;
      if(!pendingWrites){
        if(readRecovery()?.draft?.owner===recoveryOwner)discardDraft();
        await window.stagebornWindow.action('close');
      }
    }catch(error){say(t('Не удалось сохранить сессии: ')+error.message);}
    finally{exitPending=false;}
  }
  function startSessionRecovery(){
    sessionBaseline=JSON.stringify(captureSession());
    for(const node of [status,document.querySelector('#currentMaterial')]){
      const update=()=>{node.title=node.textContent.trim();};
      new MutationObserver(update).observe(node,{childList:true,subtree:true,characterData:true});
      update();
    }
    window.stagebornWindow?.onClose?.(requestSessionExit);
    window.stagebornWindow?.action('guard-close');
    setInterval(autosaveSession,15*60*1000);
  }
