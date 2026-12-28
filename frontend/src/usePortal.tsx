import type {Effect} from './Season'
import {useEffect} from 'react'
import {useQuery,keepPreviousData} from '@tanstack/react-query'
import {client,invalidate} from './queries'
import {api,message} from './feedApi'
import Loading from './Loading'
import './portal.css'
import './landing.css'
export type Data={
 counts:Record<string,number>;page:number;phase:string
 effect?:Effect
 announcements:{id:number;title:string;content:string}[]
 latest:null|{id:number;comments:number;content:string;images:string[]}
 serverTime:number;clockOffset:number
 contests:(import('./roomSizes').RoomSizes&{format?:'quiz'|'cup';trophy:number;season:string;cup_minutes:number;cup_sch:number;cup_beans:number;cup_rules?:string;rules_text?:string|null;status:'open'|'ongoing'|'finished';registered:boolean;attempt?:string;occupied:number;prizes?:{beans:number;sch:number}[];medals:Record<string,string>;id:number;title:string;description:string;max_participants:number;questions:number;start_at:string;end_at:string})[]
 tasks:{title:string;action:string;target:number;progress:number}[]
 signedIn:boolean;streak:number;day:string
}
export const local=(date:string)=>new Date(date.replace(' ','T')+'Z').toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'medium'})

export function usePortal(history=false,page=1,phase="all"){
 const path=history?'community?history=1&page='+page+'&phase='+phase:'community'
 const {data,error,refetch}=useQuery({
   queryKey:['portal',path],placeholderData:keepPreviousData,refetchInterval:60_000,refetchOnWindowFocus:true,
   queryFn:async({signal})=>{
     const d=await api<Data>(path,'GET',undefined,signal)
     return {...d,clockOffset:d.serverTime-Date.now()}
   }
 },client)
 useEffect(()=>{
   const daily=()=>invalidate(['portal'],true)
   window.addEventListener('daily-refresh',daily)
   const now=Date.now()+7*3600000
   const timer=setTimeout(()=>void refetch(),86400000-now%86400000+1000)
   return ()=>{clearTimeout(timer);window.removeEventListener('daily-refresh',daily)}
 },[refetch,data?.day])
 return {data:history&&error?undefined:data,state:error?<p role="alert">{message(error)}<button onClick={()=>void refetch()}>Thử lại</button></p>:<Loading/>}
}
