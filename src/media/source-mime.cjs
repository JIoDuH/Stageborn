// SPDX-License-Identifier: AGPL-3.0-only
const path=require('node:path');
function sourceMime(file,type){
  return /^(image|audio|video)\/[\w.+-]+$/.test(type)?type:({'.mp4':'video/mp4','.m4v':'video/mp4','.webm':'video/webm','.mov':'video/quicktime','.mkv':'video/x-matroska','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav','.flac':'audio/flac','.m4a':'audio/mp4','.aac':'audio/aac','.opus':'audio/ogg','.avi':'video/x-msvideo','.ogv':'video/ogg'}[path.extname(file).toLowerCase()]||'application/octet-stream');
}
module.exports={sourceMime};
