function clearScreen(immediate=false) {
  if(!immediate){transitionPlaceholder();return;}
  freezeBattlemap(false);
  disposeBattlemap();
  stopAtmosphere();
  cancelTransition();
  if (currentMedia && currentMedia.tagName === 'VIDEO') {
    currentMedia.pause();
    detachMedia(currentMedia);
    currentMedia.removeAttribute('src');
    currentMedia.load();
  }

  revokeCurrentURL();

  currentMedia = null;
  ++seq; img=null; cv.style.display='none';
  
  imageFrame.style.display = 'none';

  initialVisual=false;hint.style.opacity='1';stage.replaceChildren(hint);

  report('Экран очищен. Музыка продолжает играть.');
}

/* Открытие изображения или видео */

