import type {Effect} from './Season'
import {useEffect,useState} from 'react'
import {api,message} from './feedApi'
import Loading from './Loading'
import './portal.css'
import './landing.css'
export type Data={
 effect?:Effect
 announcements:{id:number;title:string;content:string}[]
 latest:null|{id:number;comments:number;content:string;images:string[]}
 serverTime:number;clockOffset:number
 contests:(import('./roomSizes').RoomSizes&{format?:'quiz'|'cup';trophy:number;season:string;cup_minutes:number;cup_sch:number;cup_beans:number;cup_rules?:string;status:'open'|'ongoing'|'finished';registered:boolean;attempt?:string;occupied:number;prizes?:{beans:number;sch:number}[];medals:Record<string,string>;id:number;title:string;description:string;max_participants:number;questions:number;start_at:string;end_at:string})[]
 tasks:{title:string;action:string;target:number;progress:number}[]
 signedIn:boolean;streak:number;day:string
}
export const local=(date:string)=>new Date(date.replace(' ','T')+'Z').toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'medium'})

export function usePortal(history=false){
 const [data,setData]=useState<Data>()
 const [error,setError]=useState('')
 const [version,setVersion]=useState(0)
 useEffect(()=>{
   const ctrl=new AbortController()
   const reload=()=>setVersion(v=>v+1)
   const refresh=()=>{if(!document.hidden)reload()}
   window.addEventListener('account-change',reload)
   window.addEventListener('daily-refresh',reload)
   document.addEventListener('visibilitychange',refresh)
   const now=Date.now()+7*3600000
   const poll=window.setInterval(refresh,60000)
   const timer=setTimeout(reload,86400000-now%86400000+1000)
   const initial=window.setTimeout(()=>{
   void api<Data>(history?'community?history=1':'community','GET',undefined,ctrl.signal).then(d=>{
     if(!ctrl.signal.aborted){setData({...d,clockOffset:d.serverTime-Date.now()});setError('')}
   }).catch(e=>{if(!ctrl.signal.aborted)setError(message(e))})
   },0)
   return ()=>{window.clearTimeout(initial);ctrl.abort();clearInterval(poll);clearTimeout(timer);window.removeEventListener('account-change',reload);window.removeEventListener('daily-refresh',reload);document.removeEventListener('visibilitychange',refresh)}
 },[version,history])
 return {data,state:error?<p role="alert">{error}<button onClick={()=>setVersion(v=>v+1)}>Thử lại</button></p>:<Loading/>}
}
