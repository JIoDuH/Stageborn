// SPDX-License-Identifier: AGPL-3.0-only
// Owns temporary media cleanup so failed filesystem operations remain retryable.
function createMediaCleanup({closeEvents,removeFile,warn=()=>{}}){
  if(typeof closeEvents!=='function'||typeof removeFile!=='function')throw new TypeError('Media cleanup requires closeEvents and removeFile functions');
  const pending=new Set();
  function remove(file){
    try{removeFile(file);pending.delete(file);return true;}
    catch(error){pending.add(file);warn(file,error);return false;}
  }
  function retry(){
    for(const file of [...pending])remove(file);
    return pending.size;
  }
  function drop(peer){
    closeEvents(peer);
    retry();
    for(const media of peer.media.values()){
      if(media.original)continue;
      remove(media.path);
    }
    peer.media.clear();
    return pending.size;
  }
  return {drop,remove,retry,get pendingCount(){return pending.size;}};
}
module.exports={createMediaCleanup};
