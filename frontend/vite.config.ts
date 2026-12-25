import {browserCache} from './browserCache.ts'
import {attachChat,refreshActivity} from './chatServer.ts'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [browserCache(),react(),{
    name:'scholink-chat',
    configureServer({httpServer}){if(httpServer)attachChat(httpServer,undefined,true)},
    configurePreviewServer({httpServer}){if(httpServer)attachChat(httpServer,undefined,true)}
  }],
  server: { proxy: { '/api': {
    target:'http://127.0.0.1:8000',
    configure(proxy){
      proxy.on('proxyRes',(res,req)=>{
        const tags=res.headers['x-activity']
        delete res.headers['x-activity']
        delete res.headers['x-activity-key']
        if(typeof tags==='string'&&(res.statusCode??500)<300){
          refreshActivity(tags,req.url?.includes('/chats/')&&req.url.endsWith('/read')||false)
        }
      })
    }
  } } },
})