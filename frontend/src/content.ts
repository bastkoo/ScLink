import type {JSONContent} from '@tiptap/core'
export const prefix='SL1:'
export type Part=['t',string,number]|['m',string]|['i',number,number?]
const masks:Record<string,number>={bold:1,italic:2,underline:4,strike:8,code:16}

export function pack(doc:JSONContent){
  const parts:Part[]=[]
  const photos:string[]=[]
  const lines=doc.content??[]
  lines.forEach((line,i)=>{
    if(i)parts.push(['t','\n',0])
    for(const node of line.content??[]){
      if(node.type==='text')parts.push(['t',node.text??'',node.marks?.reduce((m,v)=>m|(masks[v.type]??0),0)??0])
      if(node.type==='hardBreak')parts.push(['t','\n',0])
      if(node.type==='math')parts.push(['m',node.attrs?.latex])
      if(node.type==='image'){
        parts.push(['i',photos.length,node.attrs?.percent??100])
        photos.push(node.attrs?.src)
      }
    }
  })
  const text=parts.every(p=>p[0]==='t'&&!p[2])?parts.map(p=>p[1]).join(''):null
  const content=text!==null&&!text.startsWith(prefix)?text:prefix+JSON.stringify(parts)
  return {content,photos,empty:parts.every(p=>p[0]==='t'&&!p[1].trim())}
}

// Stored markup is data only. Image nodes can reference this post's own upload slots.
export function unpack(text:string):Part[]|null{
  if(!text.startsWith(prefix))return null
  try{
    const parts=JSON.parse(text.slice(prefix.length))
    if(Array.isArray(parts)&&parts.length<=1000&&parts.every(p=>Array.isArray(p)&&(
      (p[0]==='t'&&typeof p[1]==='string'&&Number.isInteger(p[2]))||
      (p[0]==='m'&&typeof p[1]==='string'&&p[1].length<=1000)||
      (p[0]==='i'&&Number.isInteger(p[1])&&p[1]>=0&&p[1]<4&&(p[2]===undefined||(Number.isInteger(p[2])&&p[2]>=20&&p[2]<=100)))
    )))return parts
  }catch{ /* Legacy plain text. */ }
  return null
}


export function editableDocument(text:string):JSONContent{
  const lines:JSONContent[]=[]
  let line:JSONContent[]=[]
  for(const part of unpack(text)??[['t',text,0] as Part]){
    if(part[0]==='m')line.push({type:'math',attrs:{latex:part[1]}})
    if(part[0]!=='t')continue
    const marks=Object.entries(masks).filter(([,mask])=>part[2]&mask).map(([type])=>({type}))
    part[1].split('\n').forEach((chunk,i)=>{
      if(i){lines.push({type:'paragraph',content:line});line=[]}
      if(chunk)line.push({type:'text',text:chunk,marks})
    })
  }
  return {type:'doc',content:[...lines,{type:'paragraph',content:line}]}
}
