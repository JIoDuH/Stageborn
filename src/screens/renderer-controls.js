function togglePlay() {
  if (!currentMedia || currentMedia.tagName !== 'VIDEO') return;

  if (currentMedia.paused) {
    currentMedia.play().catch(() => {
      report('Не удалось запустить видео');
    });
  } else {
    currentMedia.pause();
  }
}

function toggleMute() {
  if (!currentMedia || currentMedia.tagName !== 'VIDEO') return;

  if(videoMutes.has(currentMedia))videoMutes.delete(currentMedia);else videoMutes.add(currentMedia);
  mediaGain(currentMedia);

  report(
    videoMutes.has(currentMedia)
      ? 'Звук выключен'
      : 'Звук включён'
  );
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  } else {
    document.exitFullscreen().catch(() => {});
  }
}

if(window.stagebornNetwork?.token){const unlock=()=>{if(mixer?.ctx.state!=='running')mixer?.ctx.resume().catch(()=>{});if(currentAudio?.stagebornPending){const a=currentAudio;a.play().then(()=>a.stagebornPending=false).catch(()=>{});}if(currentMedia?.tagName==='VIDEO'&&currentMedia.muted){currentMedia.muted=false;currentMedia.play().catch(()=>{});}};document.addEventListener('click',unlock);document.addEventListener('keydown',unlock);}
