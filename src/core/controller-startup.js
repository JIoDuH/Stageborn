  /* Синхронизация списка после закрытия окон */

  window.addEventListener('focus', pruneClosedScreens);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) pruneClosedScreens();
  });

  /* Начальное состояние */
  screens.set('controller',{ready:true,name:'Пульт',playlist:[],shuffleBag:[],playlistMode:'shuffle',currentTrackId:null,playing:false,paused:false,visualSettings:{...visualDefaults}});
  sendAudioSettings('controller',screens.get('controller'));

  render();
  renderScreens();
  refreshAudioDevices();
  renderPlaylist();
  window.stagebornUI.onLanguageChange(()=>{for(const [id,screen] of screens)if(id!=='controller'&&screen.ready)sendScreenLanguage(id);
    render();renderSessions();renderScreens();renderPlaylist();renderEffects();});
  startSessionRecovery();
  restoreLibrary().then(offerSessionRecovery);

})();
