declare const __ARENA_AUDIO_VERSIONS__:Record<string,string>
export function arenaAudio(file:string){
  if(typeof __ARENA_AUDIO_VERSIONS__==='undefined')return '/audio/arena/'+file
  return '/audio/arena/'+file+'?v='+__ARENA_AUDIO_VERSIONS__[file]
}
