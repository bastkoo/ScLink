import {arenaAudio} from './arenaAudio'
import {useEffect,useRef} from 'react'

export const examTheme=arenaAudio('arena-theme.mp3')
export const lobbyTheme=arenaAudio('looptape-lobby.mp3')

export function useContestMusic(track:string,enabled:boolean,low=false){
 const audio=useRef<HTMLAudioElement|null>(null)
 useEffect(()=>{
   const player=new Audio()
   player.loop=true
   player.preload='none'
   player.src=track
   audio.current=player
   return ()=>{
     audio.current=null
     player.pause()
     player.removeAttribute('src')
     player.load()
   }
 },[track])
 useEffect(()=>{
   if(audio.current)audio.current.volume=low ? .09 : .23
 },[track,low])
 useEffect(()=>{
   const player=audio.current
   if(!enabled||!player)return
   const sync=()=>{
     if(document.hidden)player.pause()
     else if(player.paused)void player.play().catch(()=>{})
   }
   sync()
   window.addEventListener('click',sync)
   window.addEventListener('keydown',sync)
   document.addEventListener('visibilitychange',sync)
   return ()=>{
     window.removeEventListener('click',sync)
     window.removeEventListener('keydown',sync)
     document.removeEventListener('visibilitychange',sync)
     player.pause()
   }
 },[track,enabled])
}
