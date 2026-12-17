  /* Типы файлов */

  const mediaKinds = new WeakMap();
  function mediaKind(f) {
    if (mediaKinds.has(f)) return mediaKinds.get(f);
    const name = f.name || '';
    const type = f.type || '';
    if (/\.(mp3|ogg|oga|wav|flac|m4a|aac|opus|weba|aiff?|wma|alac|mka)$/i.test(name) || type.startsWith('audio/')) return 'audio';
    if (/\.(png|jpe?g|webp)$/i.test(name) || /^image\/(png|jpeg|webp)$/.test(type)) return 'image';
    if (/\.(mp4|m4v|webm|mkv|avi|mov|ogv)$/i.test(name) || type.startsWith('video/')) return 'video';
    return 'unknown';
  }
  const isImage = f => mediaKind(f) === 'image';
  const isVideo = f => mediaKind(f) === 'video';
  const isAudio = f => mediaKind(f) === 'audio';

