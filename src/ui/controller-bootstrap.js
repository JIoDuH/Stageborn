(() => {
  const versionLabel=document.querySelector('#buildVersion');
  if(versionLabel&&window.stagebornApp){
    window.stagebornApp.version().then(version=>{
      if(typeof version==='string'&&version.trim())versionLabel.textContent='Stageborn '+version;
    }).catch(()=>{});
  }
  const t=value=>window.stagebornUI.t(value);
  const stageDialog=document.querySelector('#stageDialog');
  let dialogQueue=Promise.resolve();
  function askDialog(message, initial=null, action='Подтвердить') {
    const task=()=>new Promise(resolve=>{
      const field=document.querySelector('#stageDialogInput');
      document.querySelector('#stageDialogText').textContent=t(message);
      document.querySelector('#stageDialogOK').textContent=t(action);
      field.hidden=initial===null;field.value=initial??'';
      stageDialog.returnValue='cancel';
      stageDialog.addEventListener('close',()=>resolve(stageDialog.returnValue==='ok'?(initial===null?true:field.value):null),{once:true});
      stageDialog.showModal();
      if(initial!==null){field.focus();field.select();}else stageDialog.querySelector('[value=cancel]').focus();
    });
    const result=dialogQueue.then(task);dialogQueue=result.catch(()=>{});return result;
  }
  if(window.stagebornWindow){
    document.querySelector('#nativeTitle').hidden=false;
    document.querySelector('#nativeMin').onclick=()=>window.stagebornWindow.action('minimize');
    document.querySelector('#nativeMax').onclick=()=>window.stagebornWindow.action('maximize');
    document.querySelector('#nativeClose').onclick=()=>requestSessionExit();

  }
  const channel = new BroadcastChannel('stageborn-v1');

  const input = document.querySelector('#fileInput');
  const audioList = document.querySelector('#filesAudio');
  const imageList = document.querySelector('#filesImages');
  const videoList = document.querySelector('#filesVideo');
  const status = document.querySelector('#status');
  const mediaPanel = document.querySelector('#mediaPanel');

  const playButton = document.querySelector('#play');
  const clearScreenButton = document.querySelector('#clearScreen');
  const screenSelector = document.querySelector('#screenSelector');

  const playlistElement = document.querySelector('#playlist');
  const playlistScreenName = document.querySelector('#playlistScreenName');
  const playlistState = document.querySelector('#playlistState');

  const addToPlaylistButton = document.querySelector('#addToPlaylist');
  const startPlaylistButton = document.querySelector('#startPlaylist');
  const pausePlaylistButton = document.querySelector('#pausePlaylist');
  const stopPlaylistButton = document.querySelector('#stopPlaylist');
  const shufflePlaylistButton = document.querySelector('#shufflePlaylist');
  const removeFromPlaylistButton = document.querySelector('#removeFromPlaylist');
  const clearPlaylistButton = document.querySelector('#clearPlaylist');

  let files = [];
  let selected = -1;
  const selection=new Set();let anchor=null;const effects=new Map();
  let selectedPlaylistIndex = -1;

  const screens = new Map();

  document.addEventListener('pointerdown',event=>{
    for(const menu of document.querySelectorAll('.sessionMenu[open]')){
      if(!menu.contains(event.target))menu.open=false;
    }
  },true);
  let nextScreenNumber = 1;
  let activeScreenId = 'controller'; let musicId='controller'; const musicSelections=new Map();
  let nextTrackId = 1;

  let thumbnailURLs = [];

  const say = s => status.textContent = window.stagebornUI.status(s);
  window.stagebornUI.onLanguageChange(()=>{status.textContent='';});

  function getScreenName(screenId) {
    if(screenId==='controller')return t('Пульт');
    const screen = screens.get(screenId)||(typeof groupFor==='function'?groupFor(screenId):null);
    if (screen && screen.name) return screen.name;
    return t(screen?.remote?'Сетевой экран ':'Экран ') + (screen?.displayNumber ?? screenId.replace('screen-', ''));
  }

