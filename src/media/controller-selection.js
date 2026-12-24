  /* Медиатека */

  function chosenFiles(){return files.filter(f=>selection.has(f));}
  function visibleIndices(){return [...document.querySelectorAll('.library-column:not([hidden]) .item[data-index]:not([hidden])')].map(e=>Number(e.dataset.index));}
  function syncSelection(){for(const e of document.querySelectorAll('.library-column .item[data-index]')){const active=selection.has(files[Number(e.dataset.index)]);if(e.classList.contains('selected')!==active)e.classList.toggle('selected',active);const pressed=String(active);if(e.getAttribute('aria-pressed')!==pressed)e.setAttribute('aria-pressed',pressed);}}
  document.addEventListener('keydown',e=>{if(e.target.closest('input,textarea,select,[contenteditable]'))return;if(e.ctrlKey&&e.key.toLowerCase()==='a'&&mediaPanel.contains(document.activeElement)){e.preventDefault();selection.clear();for(const i of visibleIndices())selection.add(files[i]);}else if(e.key==='Escape'){selection.clear();anchor=null;if(typeof selectedMapId!=='undefined'&&selectedMapId){selectedMapId=null;filterMedia();}}else return;selected=files.indexOf([...selection].at(-1));syncSelection();updateButtons();});
