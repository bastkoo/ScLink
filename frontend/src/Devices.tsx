import {useEffect, useState} from 'react'
import {MonitorSmartphone} from 'lucide-react'
import {api} from './feedApi'
import {errorToast} from './feedback'

type Device = {id:string; label:string; current:boolean; seen:string; expires:string}
const date = (s:string) => new Date(s).toLocaleString('vi-VN',{dateStyle:'short',timeStyle:'short'})

export default function Devices(){
  const [items,setItems] = useState<Device[]>()
  const [busy,setBusy] = useState(false)
  const [failed,setFailed] = useState(false)
  useEffect(()=>{
    const controller = new AbortController()
    api<{devices:Device[]}>('auth/devices','GET',undefined,controller.signal)
      .then(data=>setItems(data.devices))
      .catch(()=>{if(!controller.signal.aborted)setFailed(true)})
    return ()=>controller.abort()
  },[])
  async function revoke(id:string){
    if(!confirm(id==='all'?'Đăng xuất tất cả thiết bị, kể cả thiết bị này?':'Đăng xuất thiết bị đã chọn?'))return
    setBusy(true)
    try {
      await api('auth/devices/'+id,'POST')
      if(id==='all')location.replace('/')
      else setItems(list=>list?.filter(d=>d.id!==id))
    } catch(e){errorToast(e instanceof Error?e.message:'Chưa thể đăng xuất.')}
    finally{setBusy(false)}
  }
  return <section className="settingsPanel devicePanel">
    <h2><MonitorSmartphone/>Thiết bị đăng nhập</h2>
    {!items&&<p role="status">{failed?'Không tải được thiết bị. Hãy tải lại trang.':'Đang tải thiết bị…'}</p>}
    {items?.map(d=><div key={d.id} className="deviceRow">
      <div><strong>{d.label}</strong>{d.current&&<span>Thiết bị này</span>}
        <p>Hoạt động gần nhất {date(d.seen)} · Hết hạn {date(d.expires)}</p>
      </div>
      {!d.current&&<button type="button" disabled={busy} onClick={()=>revoke(d.id)}>Đăng xuất</button>}
    </div>)}
    {items&&<button className="deviceAll" type="button" disabled={busy} onClick={()=>revoke('all')}>Đăng xuất tất cả thiết bị</button>}
  </section>
}
