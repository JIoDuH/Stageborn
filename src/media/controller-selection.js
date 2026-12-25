  /* Медиатека */
  function chosenFiles(){return files.filter(f=>selection.has(f));}
  function selectedVisualFile(){
    const chosen=chosenFiles(),maps=typeof selectedMapIds==='undefined'?[]:[...selectedMapIds];
    if(chosen.length+maps.length!==1)return null;
    if(chosen.length)return chosen[0];
    const entry=mapCatalog.get(maps[0]);
    return entry?files.find(f=>fileKeys.get(f)===entry.map.base)||null:null;
  }
  function visibleIndices(){return [...document.querySelectorAll('.library-column:not([hidden]) .item[data-index]:not([hidden])')].map(e=>Number(e.dataset.index));}
  function visibleMapIds(){return [...document.querySelectorAll('#filesMaps .preparedMapItem')].map(e=>e.dataset.mapId);}
  function syncSelection(){
    for(const e of document.querySelectorAll('.library-column .item[data-index]')){
      const active=selection.has(files[Number(e.dataset.index)]);
      if(e.classList.contains('selected')!==active)e.classList.toggle('selected',active);
      const pressed=String(active);if(e.getAttribute('aria-pressed')!==pressed)e.setAttribute('aria-pressed',pressed);
    }
    if(typeof selectedMapIds!=='undefined')for(const e of document.querySelectorAll('#filesMaps .preparedMapItem')){
      const active=selectedMapIds.has(e.dataset.mapId);
      if(e.classList.contains('selected')!==active)e.classList.toggle('selected',active);
      const pressed=String(active);if(e.getAttribute('aria-pressed')!==pressed)e.setAttribute('aria-pressed',pressed);
    }
  }
  document.addEventListener('keydown',e=>{
    if(e.target.closest('input,textarea,select,[contenteditable]'))return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'&&mediaPanel.contains(document.activeElement)){
      e.preventDefault();selection.clear();
      if(mediaCategory==='map'){
        selectedMapIds.clear();for(const id of visibleMapIds())selectedMapIds.add(id);
        mapAnchor=visibleMapIds()[0]??null;selectedMapId=visibleMapIds().at(-1)??null;
      }else{
        for(const i of visibleIndices())selection.add(files[i]);
        if(mediaCategory==='all'){selectedMapIds.clear();for(const id of visibleMapIds())selectedMapIds.add(id);mapAnchor=visibleMapIds()[0]??null;selectedMapId=visibleMapIds().at(-1)??null;}
        else{selectedMapIds.clear();mapAnchor=null;selectedMapId=null;}
      }
    }else if(e.key==='Escape'){
      selection.clear();anchor=null;
      if(typeof selectedMapIds!=='undefined')selectedMapIds.clear();
      if(typeof mapAnchor!=='undefined')mapAnchor=null;
      if(typeof selectedMapId!=='undefined')selectedMapId=null;
    }else return;
    selected=files.indexOf([...selection].at(-1));syncSelection();updateButtons();
  });
