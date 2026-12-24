import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import type {Connect,Plugin} from 'vite'

const folder=new URL('./public/audio/arena/',import.meta.url)
const audio=/\.(?:mp3|ogg|wav)$/i
const hashed=/^\/assets\/[\w.-]+-[\w-]{8,}\.(?:js|css|woff2?|ttf|svg|webp|png|avif)$/i

export function browserCache():Plugin {
  const versions:Record<string,string>={}
  for(const file of readdirSync(folder).filter(name=>audio.test(name))){
    versions[file]=createHash('sha256').update(readFileSync(new URL(file,folder))).digest('hex').slice(0,16)
  }
  function install(server:Connect.Server,preview:boolean){
    server.use((req,res,next)=>{
      if(!req.url||!['GET','HEAD'].includes(req.method??''))return next()
      const {pathname,searchParams}=new URL('http://localhost'+req.url)
      if(pathname.startsWith('/api/'))return next()
      const name=pathname.slice('/audio/arena/'.length)
      const versioned=pathname.startsWith('/audio/arena/')&&audio.test(name)&&versions[name]===searchParams.get('v')
      const policy=preview&&hashed.test(pathname)?'public, max-age=31536000, immutable':
        versioned?'public, max-age=2592000, immutable':
        /^\/[\w.-]+\.svg$/i.test(pathname)?'public, max-age=3600':
        pathname.startsWith('/audio/')||pathname==='/voice-processor.js'?'no-cache':null
      // Apply after Vite's static middleware sets its own headers, including for byte ranges.
      const writeHead=res.writeHead
      res.writeHead=function(status:number,...args:unknown[]){
        const index=typeof args[0]==='string'?1:0
        const headers=args[index] as Record<string,unknown>|undefined
        const html=String(headers?.['Content-Type']??res.getHeader('Content-Type')).includes('text/html')
        if([200,206,304].includes(status)&&(html||policy)){
          const value=html?'no-cache':policy!
          res.setHeader('Cache-Control',value)
          if(headers&&!Array.isArray(headers))args[index]={...headers,'Cache-Control':value}
        }
        return Reflect.apply(writeHead,res,[status,...args])
      }
      next()
    })
  }
  return {
    name:'scholink-browser-cache',
    config:()=>({define:{__ARENA_AUDIO_VERSIONS__:JSON.stringify(versions)}}),
    configureServer(server){
      const {middlewares,watcher}=server
      install(middlewares,false)
      watcher.on('change',file=>{
        if(file.startsWith(fileURLToPath(folder))&&audio.test(file))void server.restart()
      })
    },
    configurePreviewServer({middlewares}){install(middlewares,true)}
  }
}
