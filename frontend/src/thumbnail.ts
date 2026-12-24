export function thumbnail(url:string){
  return /^\/api\/v1\/media\/cloud\/[a-f0-9]{32}$/.test(url)?url+'?thumb=1':url
}
