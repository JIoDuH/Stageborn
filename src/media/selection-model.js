(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.stagebornMediaSelection=factory();
})(globalThis,function(){
  'use strict';
  function applyGesture(selection,visibleKeys,key,event={},anchorKey=null){
    const visible=Array.isArray(visibleKeys)?visibleKeys:[],additive=!!(event.ctrlKey||event.metaKey);
    let nextAnchor=anchorKey;
    if(event.shiftKey&&anchorKey!==null){
      const from=visible.indexOf(anchorKey),to=visible.indexOf(key);
      if(from>=0&&to>=0){
        if(!additive)selection.clear();
        for(const item of visible.slice(Math.min(from,to),Math.max(from,to)+1))selection.add(item);
      }else{if(!additive)selection.clear();selection.add(key);nextAnchor=key;}
    }else if(additive){
      if(selection.has(key))selection.delete(key);else selection.add(key);
      nextAnchor=key;
    }else{selection.clear();selection.add(key);nextAnchor=key;}
    return {anchor:nextAnchor,active:key,selected:new Set(selection)};
  }
  function prune(selection,visibleKeys){const visible=new Set(visibleKeys);for(const key of selection)if(!visible.has(key))selection.delete(key);return selection;}
  return Object.freeze({applyGesture,prune});
});
