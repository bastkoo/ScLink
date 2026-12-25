import {QueryClient} from '@tanstack/react-query'

export const client=new QueryClient({defaultOptions:{queries:{
  staleTime:30_000,gcTime:300_000,retry:false,refetchOnWindowFocus:false,
  networkMode:'always'
}}})

export function invalidate(groups:string[],active=false){
  for(const group of groups){
    const queryKey=[group]
    client.removeQueries({queryKey,type:'inactive'})
    void client.invalidateQueries({queryKey,refetchType:active?'active':'none'})
  }
}

export function written(path:string){
  if(/^(posts|comments)(\/|$)/.test(path)){
    invalidate(['feed','detail','home','profile','ranks','pets','portal','clubs'])
  }else if(path.startsWith('clubs')){
    invalidate(['clubs','profile','feed','home','detail'])
  }else if(path==='me'||path==='me/pet'){
    invalidate(['profile','clubs'])
  }else if(path.startsWith('admin/')){
    invalidate(['news','portal','clubs','pets','home','feed','ranks','detail','profile'])
  }else if(path.endsWith('/register')||path==='checkin'){
    invalidate(['portal','profile','pets','clubs'])
  }
}

// Legacy screens that keep their local form state share in-flight GETs.
// A component aborts its subscription, not another component's request.
export function cachedRead<T>(group:string,path:string,ttl:number,load:(signal:AbortSignal)=>Promise<T>){
  return client.fetchQuery({queryKey:[group,path],staleTime:ttl,queryFn:({signal})=>load(signal)})
}
