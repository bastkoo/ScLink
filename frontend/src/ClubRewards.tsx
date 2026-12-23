import type {Data} from './Clubs'
import {Bean} from './PetArt'
import SchIcon from './SchIcon'
import ClubChampion from './ClubChampion'

const ranks=['1','2','3','4–10','11–20']
export default function ClubRewards({data,edit=false}:{data:Data;edit?:boolean}){
 function value(amount:number,key:'beans'|'rewards_sch',rank:string){
   return edit?<input name={key+'[]'} aria-label={(key==='beans'?'Đậu':'Sch')+' cho Top '+rank}
     type="number" min={0} max={1000000} required defaultValue={amount}/>:amount.toLocaleString('vi-VN')
 }
 return <>
   {!edit&&<div className="championNote"><ClubChampion year={data.year}/><div>
     <strong>Huy hiệu vô địch</strong>
     <p>Mỗi thành viên CLB hạng nhất nhận thêm huy hiệu trên trang cá nhân.</p>
   </div></div>}
   <table className="rewardTable">
     <caption>Mức thưởng cho mỗi thành viên cuối năm</caption>
     <thead><tr><th scope="col">Thứ hạng</th><th scope="col"><Bean/> Đậu</th><th scope="col"><SchIcon/> Sch</th></tr></thead>
     <tbody>{data.beans?.map((amount,i)=><tr key={i}>
       <th scope="row">TOP {ranks[i]}</th>
       <td>{value(amount,'beans',ranks[i])}</td>
       <td>{value(data.rewards_sch[i],'rewards_sch',ranks[i])}</td>
     </tr>)}</tbody>
   </table>
 </>
}
