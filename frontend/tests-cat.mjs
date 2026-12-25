import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {JSDOM} from 'jsdom'
import {createElement as h,act} from 'react'

for(const kind of ['cat','dog','hamster','capybara'])test(kind+' movement, boundaries and cleanup',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom'})
 t.after(()=>vite.close())
 const {window}=new JSDOM('<div id="root"></div>',{url:'http://localhost/trang-ca-nhan',pretendToBeVisual:true})
 const {document}=window
 let frame,now=0,reduced=false
 t.mock.method(performance,'now',()=>now)
 const preference=new window.EventTarget()
 Object.defineProperty(preference,'matches',{get:()=>reduced})
 window.matchMedia=()=>preference
 Object.defineProperty(document.documentElement,'clientWidth',{value:1100})
 Object.defineProperty(window.HTMLElement.prototype,'offsetWidth',{get(){return 100}})
 Object.assign(globalThis,{window,document,IS_REACT_ACT_ENVIRONMENT:true,
   ResizeObserver:class{observe(){}disconnect(){}},
   requestAnimationFrame:fn=>{frame=fn;return 1},cancelAnimationFrame:()=>{frame=null}})
 const {createRoot}=await import('react-dom/client')
 const root=createRoot(document.querySelector('#root'))
 t.after(async()=>{await act(()=>root.unmount());window.close()})
 const {default:Footer}=await vite.ssrLoadModule('/src/Footer.tsx')
 const {default:Cat}=await vite.ssrLoadModule('/src/ProfileCat.tsx')
 await act(()=>root.render(h('div',{},h(Cat,{kind}),h(Footer))))
 const footer=document.querySelector('.appFooter')
 assert.match(footer.textContent,/Nguyễn Quốc Đạt/)
 assert.deepEqual([...footer.querySelectorAll('nav a')].map(a=>a.href),['https://www.facebook.com/qdat.11/','https://github.com/bastkoo'])
 const cat=document.querySelector('.profileCat')
 assert.equal(cat.querySelectorAll('.catLeg').length,4)
 assert.ok(cat.querySelector('.scratchPaw'))
 if(kind!=='cat')assert.equal(cat.querySelector('.walkingPet').dataset.kind,kind)
 function floor(top){
   footer.getBoundingClientRect=()=>({top})
   window.dispatchEvent(new window.Event('scroll'))
 }
 function tick(ms){
   for(let i=0;i<ms;i+=20)frame(now+=20)
 }
 const position=()=>Number(cat.style.transform.split('(')[1].split('px')[0])
 function mouse(x,y){
   window.dispatchEvent(Object.assign(new window.MouseEvent('pointermove',{clientX:x,clientY:y}),{pointerType:'mouse'}))
 }
 floor(1600)
 assert.equal(cat.style.bottom,'0px')
 tick(4900)
 assert.equal(cat.dataset.pose,'walk')
 tick(200)
 assert.equal(cat.dataset.pose,'scratch')
 const rest=position()
 tick(2800)
 assert.equal(position(),rest)
 tick(200)
 assert.equal(cat.dataset.pose,'walk')
 floor(window.innerHeight-120)
 assert.equal(cat.style.bottom,'120px')
 mouse(950,window.innerHeight-140)
 tick(200)
 assert.equal(cat.dataset.pose,'run')
 assert.ok(position()>rest+50)
 mouse(position()+74,window.innerHeight-225)
 tick(180)
 assert.equal(cat.dataset.pose,'jump')
 assert.ok(parseFloat(cat.style.getPropertyValue('--lift'))<0)
 tick(600)
 assert.equal(parseFloat(cat.style.getPropertyValue('--lift')),0)
 reduced=true
 preference.dispatchEvent(new window.Event('change'))
 assert.equal(frame,null)
 floor(1200)
 assert.equal(cat.style.bottom,'0px')
 reduced=false
 preference.dispatchEvent(new window.Event('change'))
 assert.ok(frame)
 await act(()=>root.render(h(Footer)))
 assert.equal(frame,null)
 assert.equal(document.querySelector('.profileCat'),null)
})

test('sparrow pecks, owl flies and monkey interrupts meals on scroll',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom'})
 const {window}=new JSDOM('<main class="memberPage"><section class="showcase"></section><section class="activityBoard"></section><div id="root"></div></main>')
 const {document}=window
 Object.assign(globalThis,{window,document,IS_REACT_ACT_ENVIRONMENT:true})
 window.matchMedia=()=>new window.EventTarget()
 const jobs=new Map()
 window.setTimeout=(fn,ms)=>{jobs.set(ms,fn);return ms}
 window.clearTimeout=id=>jobs.delete(id)
 let flights=0
 window.HTMLElement.prototype.animate=(_,options)=>{assert.ok([1350,600].includes(options.duration));flights++;return {cancel(){}}}
 Object.defineProperty(window.HTMLElement.prototype,'offsetWidth',{get:()=>80})
 document.querySelectorAll('section').forEach((card,i)=>{
   card.getBoundingClientRect=()=>({left:50,width:700,top:220+i*300,bottom:480+i*300})
 })
 const {createRoot}=await import('react-dom/client')
 const root=createRoot(document.querySelector('#root'))
 t.after(async()=>{await act(()=>root.unmount());window.close();await vite.close()})
 const {default:Bird}=await vite.ssrLoadModule('/src/ProfileBird.tsx')
 await act(()=>root.render(h(Bird,{level:3})))
 const bird=document.querySelector('.profileBird')
 const start=bird.style.transform
 assert.equal(bird.dataset.flying,'false')
 jobs.get(5000)()
 assert.equal(bird.dataset.pecking,'true')
 assert.equal(flights,0)
 jobs.get(2000)()
 assert.notEqual(bird.style.transform,start)
 assert.equal(flights,1)
 jobs.get(6350)()
 window.dispatchEvent(new window.Event('scroll'))
 jobs.get(120)()
 assert.equal(bird.dataset.pecking,'false')
 assert.equal(flights,2)
 assert.equal(bird.style.transform,start)
 await act(()=>root.render(h(Bird,{level:2,kind:'owl'})))
 jobs.get(5000)()
 assert.equal(flights,3)
 assert.ok(bird.querySelector('.owlWing'))
 const {default:Monkey}=await vite.ssrLoadModule('/src/ProfileMonkey.tsx')
 Object.defineProperty(document.documentElement,'scrollHeight',{value:1800})
 await act(()=>root.render(h(Monkey,{level:2})))
 const monkey=document.querySelector('.profileMonkey')
 assert.ok(monkey.querySelectorAll('.vineLeaf').length>=5)
 assert.ok(monkey.querySelector('.monkeyTail'))
 assert.equal(monkey.dataset.seated,'false')
 jobs.get(6000)()
 assert.equal(monkey.dataset.eating,'true')
 jobs.get(2000)()
 assert.equal(monkey.dataset.eating,'false')
 jobs.get(6000)()
 window.scrollY=1100
 window.dispatchEvent(new window.Event('scroll'))
 assert.equal(monkey.dataset.eating,'false')
 jobs.get(120)()
 assert.equal(monkey.dataset.seated,'true')
 jobs.get(610)()
 assert.equal(monkey.dataset.eating,'true')
 window.scrollY=0
 window.dispatchEvent(new window.Event('scroll'))
 assert.equal(monkey.dataset.eating,'false')
 jobs.get(120)()
 assert.equal(monkey.dataset.seated,'false')
 assert.equal(monkey.dataset.jumping,'true')
})
