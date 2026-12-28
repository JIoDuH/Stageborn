function mediaURL(file){return file instanceof Blob?URL.createObjectURL(file):new URL(file.url,location.origin).href;}
const channel = window.stagebornNetwork?.token ? window.stagebornNetwork.remote() : new BroadcastChannel('stageborn-v1');

const params = new URLSearchParams(window.location.search);
const screenId = params.get('id') || 'screen-1';

/* Резервная проверка: закрытие пульта завершает принадлежащий ему экран. */
const controllerWindow = window.opener;
if (controllerWindow) {
  const controllerWatch = setInterval(() => {
    if (controllerWindow.closed) {
      clearInterval(controllerWatch);
      window.close();
    }
  }, 1000);
  window.addEventListener('pagehide', event => {
    if (!event.persisted) clearInterval(controllerWatch);
  });
}


if(params.has('lang'))window.stagebornUI.setLanguage(params.get('lang'));
let customScreenName=false;
let displayNumber=Number(params.get('number'))||screenId.replace('screen-', '');
let screenName = window.stagebornUI.t('Экран ') + displayNumber;
function setScreenLanguage(language){
  if(!['ru','en'].includes(language))return;
  window.stagebornUI.setLanguage(language);
  if(!customScreenName){screenName=window.stagebornUI.t('Экран ')+displayNumber;document.title='Stageborn — '+screenName;}
}

document.title = 'Stageborn — ' + screenName;

const stage = document.getElementById('stage');
const hint = document.getElementById('hint');


let currentURL = null;
let currentMedia = null;

/* Независимый аудиоплеер */

let currentAudio = null;
let currentAudioURL = null;
let currentAudioName = '';
let currentAudioTrackId = null;

/* Орнамент */

