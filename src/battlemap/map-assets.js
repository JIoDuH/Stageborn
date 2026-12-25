(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.stagebornBattlemapAssets=api;
})(globalThis,function(){
  'use strict';
  function available(file){
    return !!file&&!file.missing&&(file instanceof Blob||(
      typeof file.url==='string'&&/^\/network\/local-media\?id=[A-Za-z0-9_-]+$/.test(file.url)));
  }
  function source(file,urls=URL){
    if(!available(file))throw Error('unavailable local media');
    const owned=file instanceof Blob,url=owned?urls.createObjectURL(file):file.url;
    let closed=false;
    return {url,close:()=>{if(closed)return;closed=true;if(owned)urls.revokeObjectURL(url);}};
  }
  const MAX_LAYER_PIXELS=64*1024*1024;
  function checkBudget(images,extra){
    let total=0;
    for(const image of [...images,extra].filter(Boolean)){
      if(!Number.isSafeInteger(image.width)||image.width<=0||!Number.isSafeInteger(image.height)||image.height<=0)throw Error('invalid image dimensions');
      const pixels=image.width*image.height;
      if(!Number.isSafeInteger(pixels)||pixels<=0)throw Error('invalid image dimensions');
      total+=pixels;if(total>MAX_LAYER_PIXELS)throw Error('layer pixel budget exceeded');
    }
    return total;
  }
  async function bitmap(file,decode=globalThis.createImageBitmap,fetcher=globalThis.fetch,signal){
    if(!available(file))throw Error('unavailable local media');
    signal?.throwIfAborted();
    let blob=file;
    if(!(file instanceof Blob)){
      const response=await fetcher(file.url,{credentials:'same-origin',redirect:'error',signal});
      if(!response.ok)throw Error('media unavailable');
      blob=await response.blob();
    }
    signal?.throwIfAborted();
    const image=await decode(blob);
    if(signal?.aborted){image.close();signal.throwIfAborted();}
    return image;
  }
  return Object.freeze({available,source,bitmap,checkBudget,MAX_LAYER_PIXELS});
});
