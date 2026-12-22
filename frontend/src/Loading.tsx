import {LoaderCircle} from 'lucide-react'
import './loading.css'

export default function Loading({label='Đang tải'}:{label?:string}){
  return <span role="status" className="loading"><LoaderCircle size={19} aria-hidden="true"/>{label}</span>
}
