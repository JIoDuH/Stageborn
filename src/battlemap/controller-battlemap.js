  // Transient editor; existing session formats are unchanged.
  const battlemapDialog=document.querySelector('#battlemapDialog');
  const battlemapForm=document.querySelector('#battlemapForm');
  let battlemapEdit=null,battlemapOpening=false;
  const battlemapField=name=>battlemapForm.elements.namedItem(name);
  function battlemapLocalTarget(id){
    const screen=screens.get(id);
    return id!=='controller'&&screen?.ready&&!screen.remote&&!screen.window?.closed?screen:null;
  }
  function readBattlemapFields(doc){
    const n=name=>battlemapField(name).valueAsNumber;
    const grid=battlemapField('grid').value;
    const next={...doc,view:{centerX:n('centerX'),centerY:n('centerY'),zoom:n('zoom')/100,rotation:n('rotation')},
      grid:{...doc.grid,type:grid==='none'?'none':grid==='square'?'square':'hex',visible:grid!=='none',
        orientation:grid==='flat'?'flat':'pointy',cellSize:n('cellSize'),originX:n('originX'),originY:n('originY'),
        color:battlemapField('color').value,opacity:n('opacity')/100}};
    return globalThis.stagebornBattlemapDocument.normalizeMapDocument(next);
  }
  function fillBattlemapFields(doc){
    const values={grid:doc.grid.type==='hex'?doc.grid.orientation:doc.grid.type,cellSize:doc.grid.cellSize,
      originX:doc.grid.originX,originY:doc.grid.originY,color:doc.grid.color,opacity:doc.grid.opacity*100,
      zoom:doc.view.zoom*100,rotation:doc.view.rotation,centerX:doc.view.centerX,centerY:doc.view.centerY};
    for(const [name,value] of Object.entries(values))battlemapField(name).value=value;
  }
  function battlemapError(message){document.querySelector('#battlemapError').textContent=t(message);}
  async function editBattlemap(){
    if(battlemapOpening||battlemapDialog.open)return;
    const ids=visualTargets(),id=ids[0],screen=ids.length===1?battlemapLocalTarget(id):null;
    if(!screen){say('Выбери один локальный подключённый экран.');return;}
    const chosen=chosenFiles();
    const existing=screen.battlemap;
    const file=chosen.length===0?existing?.file:chosen.length===1?chosen[0]:null;
    if(!(file instanceof Blob)||file.missing||!isImage(file)){say('Выбери одно доступное изображение в медиатеке.');return;}
    let doc=existing?.file===file?existing.doc:null;
    battlemapOpening=true;
    try{
      if(!doc){
        const bitmap=await createImageBitmap(file);
        try{
          doc=globalThis.stagebornBattlemapDocument.createMapDocument({id:crypto.randomUUID(),name:(file.name||'Map').slice(0,120),width:bitmap.width,height:bitmap.height});
          doc.grid.type='square';doc.grid.visible=true;
        }finally{bitmap.close();}
      }
      if(battlemapLocalTarget(id)!==screen)return;
      battlemapEdit={id,screen,file,doc};
      fillBattlemapFields(doc);battlemapField('pixelsPerMm').value='';
      document.querySelector('#battlemapTarget').textContent=getScreenName(id)+' — '+file.name;
      battlemapError('');battlemapDialog.showModal();
    }catch{say('Не удалось загрузить карту.');}
    finally{battlemapOpening=false;}
  }
  document.querySelector('#battlemapOpen').addEventListener('click',editBattlemap);
  document.querySelector('#battlemapCancel').onclick=()=>battlemapDialog.close();
  battlemapDialog.addEventListener('close',()=>{battlemapEdit=null;});
  document.querySelector('#battlemapCalibrate').onclick=()=>{
    try{
      const grid=battlemapField('grid').value;
      if(grid==='none')throw Error('grid');
      const size=battlemapField('cellSize').valueAsNumber*(grid==='square'?1:Math.sqrt(3));
      const zoom=globalThis.stagebornBattlemapGeometry.physicalZoom(size,battlemapField('millimeters').valueAsNumber,battlemapField('pixelsPerMm').valueAsNumber);
      if(zoom<.01||zoom>32)throw Error('zoom');
      battlemapField('zoom').value=zoom*100;battlemapError('');
    }catch{battlemapError('Недопустимые настройки карты.');}
  };
  battlemapForm.addEventListener('submit',event=>{
    event.preventDefault();
    const edit=battlemapEdit;
    if(!edit||battlemapLocalTarget(edit.id)!==edit.screen){battlemapError('Выбери один локальный подключённый экран.');return;}
    try{
      const doc=readBattlemapFields(edit.doc);
      // Reopen on explicit apply until an acknowledgement protocol is implemented.
      sendToScreen(edit.id,{type:'OPEN_BATTLEMAP',document:doc,file:edit.file});
      edit.screen.battlemap={file:edit.file,doc};edit.screen.visualFile=null;edit.doc=doc;
      renderScreens();battlemapError('Карта отправлена на экран.');
    }catch{battlemapError('Недопустимые настройки карты.');}
  });
