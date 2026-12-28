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
