(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.stagebornBattlemapPointerSound=factory();})(globalThis,function(){
'use strict';
const presets=Object.freeze({
 ping:Object.freeze({type:'sine',start:880,end:660,duration:.17,volume:.12,partials:[1]}),
 magic:Object.freeze({type:'sine',start:540,end:1080,duration:.32,volume:.09,partials:[1,2.01]}),
 chime:Object.freeze({type:'triangle',start:1320,end:990,duration:.24,volume:.085,partials:[1]})
});
function normalizeSettings(value){return {enabled:value?.enabled===true,sound:Object.prototype.hasOwnProperty.call(presets,value?.sound)?value.sound:'ping'};}
function play(context,destination,sound){
 const p=presets[sound];if(!context||!destination||!p)return false;const now=context.currentTime;
 for(const partial of p.partials){const oscillator=context.createOscillator(),gain=context.createGain();oscillator.type=p.type;oscillator.frequency.setValueAtTime(p.start*partial,now);oscillator.frequency.exponentialRampToValueAtTime(p.end*partial,now+p.duration);gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(p.volume/p.partials.length,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+p.duration);oscillator.connect(gain);gain.connect(destination);oscillator.start(now);oscillator.stop(now+p.duration);}
 return true;
}
function createGate(playSound){let lastEventId=null;return function(settings,eventId){if(typeof eventId!=='string'||!eventId||eventId===lastEventId)return false;lastEventId=eventId;const s=normalizeSettings(settings);if(!s.enabled)return false;try{playSound(s.sound);return true;}catch{return false;}};}
return Object.freeze({presets,normalizeSettings,play,createGate});
});
