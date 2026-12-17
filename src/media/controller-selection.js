  /* Медиатека */

  function chosenFiles(){return files.filter(f=>selection.has(f));}
  function visibleIndices(){return [...document.querySelectorAll('.library-column:not([hidden]) .item:not([hidden])')].map(e=>Number(e.dataset.index));}
  function syncSelection(){for(const e of document.querySelectorAll('.library-column .item')){const active=selection.has(files[Number(e.dataset.index)]);e.classList.toggle('selected',active);e.setAttribute('aria-pressed',String(active));}}
  document.addEventListener('keydown',e=>{if(e.target.closest('input,textarea,select,[contenteditable]'))return;if(e.ctrlKey&&e.key.toLowerCase()==='a'&&mediaPanel.contains(document.activeElement)){e.preventDefault();selection.clear();for(const i of visibleIndices())selection.add(files[i]);}else if(e.key==='Escape'){selection.clear();anchor=null;}else return;selected=files.indexOf([...selection].at(-1));syncSelection();updateButtons();});
