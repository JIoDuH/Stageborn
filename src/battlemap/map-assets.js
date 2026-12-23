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
    return {url,close:()=>{if(owned)urls.revokeObjectURL(url);}};
  }
  async function bitmap(file,decode=globalThis.createImageBitmap,fetcher=globalThis.fetch){
    if(!available(file))throw Error('unavailable local media');
    if(file instanceof Blob)return decode(file);
    const response=await fetcher(file.url,{credentials:'same-origin'});
    if(!response.ok)throw Error('media unavailable');
    return decode(await response.blob());
  }
  return Object.freeze({available,source,bitmap});
});
