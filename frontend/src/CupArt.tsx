import {roomSizes,type RoomSizes} from './roomSizes'
import {useId,useRef} from 'react'
import {CircleAlert,X} from 'lucide-react'
import './cup.css'

export type CupInfo=RoomSizes&{id:number;title:string;trophy:number;season:string;cup_sch:number;cup_beans:number;cup_minutes:number;cup_started?:boolean;cup_rules?:string;rules_text?:string|null;description?:string}
export type PrizeCup={gift?:boolean}&Pick<CupInfo,'id'|'title'|'trophy'|'season'>
const styles=[
 ['Bình minh','#fff39c','#ed9020'],['Đại dương','#90f9ff','#0973cd'],['Hồng ngọc','#ffb3b0','#cc1643'],
 ['Lục bảo','#a5ffe0','#029977'],['Tinh vân','#e3caff','#752cc7'],['Băng hà','#f7fcff','#7b9cce'],
 ['Hoàng hôn','#ffd287','#f25436'],['Hoa anh đào','#ffdaee','#e94ba0'],['Đêm sao','#8da9ff','#192c71'],['Hoàng gia','#ffed9e','#a54b12']
]
const shapes=[
 'M24 23H76Q76 62 50 66Q24 62 24 23Z','M21 21H79L68 53 50 67 32 53Z',
 'M24 18H76C65 38 85 48 50 67C15 48 35 38 24 18Z','M22 25L31 16 40 25 50 12 60 25 69 16 78 25 67 54 50 67 33 54Z',
 'M19 20H81Q80 48 60 53L50 67 40 53Q20 48 19 20Z'
]
export function CupArt({type=1,season}:{type?:number;season?:string}){
 const id=useId()
 const [name,light,dark]=styles[type-1]??styles[0]
 return <span className="cupArt">
   <svg viewBox="0 0 100 100" role="img" aria-label={'Cúp '+name}>
     <defs>
       <linearGradient id={id}><stop stopColor={dark}/><stop offset=".32" stopColor={light}/><stop offset=".55" stopColor={light}/><stop offset="1" stopColor={dark}/></linearGradient>
       <linearGradient id={id+'g'} x2="0" y2="1"><stop stopColor="#fff6bb"/><stop offset="1" stopColor="#e99622"/></linearGradient>
       <clipPath id={id+'clip'}><path d={shapes[(type-1)%5]}/></clipPath>
       <linearGradient id={id+'glint'}><stop stopColor="white" stopOpacity="0"/><stop offset=".44" stopColor="#fffadd" stopOpacity=".85"/><stop offset=".55" stopColor="#fff" stopOpacity=".2"/><stop offset=".72" stopColor="#fff" stopOpacity=".7"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></linearGradient>
     </defs>
     <path d={type>5?'M30 54Q11 50 5 19L30 30M70 54Q89 50 95 19L70 30':'M31 27H10Q10 54 38 55M69 27H90Q90 54 62 55'} stroke="#f4ae35" strokeWidth="6" strokeLinejoin="round" fill="none"/>
     <path d="M45 59H55Q52 77 67 79V85H33V79Q48 77 45 59" fill={'url(#'+id+'g)'}/>
     <path d={shapes[(type-1)%5]} fill={'url(#'+id+')'} stroke={type===1?'#da8c17':'#ffc959'} strokeWidth="2.4"/>
     <path d="M32 29Q34 52 45 57" stroke="#fff" strokeOpacity=".55" strokeLinecap="round" strokeWidth="4" fill="none"/>
     <circle cx="50" cy="41" r="13" fill="#23335a" stroke="#ffdf77" strokeWidth="2"/>
     <path d={type===10?'M40 36L46 40 50 33 54 40 60 36 57 48H43Z':'M50 31L53 38 60 39 55 44 56 51 50 47 44 51 45 44 40 39 47 38Z'} fill="#ffe58e"/>
     <rect x="26" y="81" width="48" height="12" rx="4" fill="#223657"/><rect x="35" y="84" width="30" height="6" rx="2" fill="#ffc451"/>
     <g clipPath={'url(#'+id+'clip)'}><g transform="skewX(-22)"><rect className="cupGlint" x="-32" y="0" width="31" height="80" fill={'url(#'+id+'glint)'}/></g></g>
     <path className="cupTwinkle" d="M78 1L81 10 89 13 81 16 78 24 75 16 67 13 75 10Z" fill="#ffdc63"/>
   </svg>
   {season&&<b>S{season}</b>}
 </span>
}
export function RoomFields({race}:{race?:Partial<CupInfo>}){
 return (<fieldset><legend>Số người mỗi phòng</legend>
     <div className="cupSizes">{roomSizes(race??{}).map((n,i)=><label key={i}>Vòng {i+1}<input type="number" name={'room_size_'+(i+1)} min="2" max="100000" required defaultValue={n}/></label>)}</div>
     <small>Chờ đủ số người cùng vòng mới bắt đầu. Mỗi phòng có ít nhất 2 người. Không giới hạn tổng số người tham gia.</small>
   </fieldset>)
}
export function CupFields({race,season=1}:{race?:Partial<CupInfo>;season?:number}){
 return <div className="cupFields">
   <div className="adminCols">
     <label>Thời lượng (phút)<input name="cup_minutes" type="number" min="1" max="10080" required defaultValue={race?.cup_minutes??60}/></label>
     <label>Tên mùa sau chữ S<input name="season" required maxLength={24} defaultValue={race?.season??season}/></label>
     <label>Sch mỗi nhà vô địch<input name="cup_sch" type="number" required min="0" max="1000000" defaultValue={race?.cup_sch??0}/></label>
     <label>Đậu mỗi nhà vô địch<input name="cup_beans" type="number" required min="0" max="1000000" defaultValue={race?.cup_beans??0}/></label>
   </div>
   <RoomFields race={race}/>

   <fieldset><legend>Chọn mẫu cúp</legend><div className="cupPicker">{styles.map(([label],i)=>
     <label key={label}><input type="radio" name="trophy" value={i+1} defaultChecked={i+1===(race?.trophy??1)}/><CupArt type={i+1}/>{label}</label>)}</div></fieldset>
 </div>
}
const cupRules=[
  "Không cần đăng ký. Nhấn Sẵn sàng trước mỗi vòng để ghép ngẫu nhiên. Bạn có thể hủy sẵn sàng khi chưa đủ người.",
  "Đáp án được khóa khi gửi. Câu tiếp theo mở khi cả nhóm trả lời xong hoặc hết giờ. Câu bỏ trống tính đủ thời gian.",
  "Ở vòng 1 và 2, tất cả người đồng hạng nhất đã trả lời ít nhất một câu được vào sảnh vòng kế tiếp. Người còn lại dừng cuộc chơi.",
  "Mỗi phòng vòng 3 trao một cúp cho người nhiều điểm nhất. Nếu hòa, ưu tiên tổng thời gian trả lời ngắn hơn, sau đó mã tài khoản nhỏ hơn.",
  "Hết giờ sự kiện, lượt chờ và vòng chưa hoàn thành sẽ kết thúc. Mỗi tài khoản chỉ thi một lượt."
].join('\n\n')
const quizRules=[
 'Đăng ký trước giờ bắt đầu. Mở phòng thi và chờ đồng hồ đếm ngược về 0 để nhận câu hỏi đầu tiên.',
 'Mỗi câu có thời gian riêng. Đáp án được khóa khi gửi. Nếu trả lời sớm, bạn chờ hết giờ của câu hiện tại để cùng chuyển sang câu tiếp theo.',
 'Bảng xếp hạng ưu tiên tổng điểm cao hơn. Nếu bằng điểm, người có tổng thời gian trả lời ngắn hơn xếp trên.',
 'Khi cuộc thi kết thúc, mở lại thẻ cuộc thi để xem kết quả và ba vị trí dẫn đầu.',
].join('\n\n')

type RuleData={rules_text?:string|null;cup_rules?:string|null}
function ruleText(cup:boolean,race?:RuleData){
 return race?.rules_text?.trim()||(cup?[cupRules,race?.cup_rules].filter(Boolean).join('\n\n'):quizRules)
}

export function RuleField({cup,race}:{cup:boolean;race?:RuleData}){
 return <label className="ruleField">Thể lệ cuộc thi
   <textarea name="rules_text" rows={9} maxLength={8000} defaultValue={ruleText(cup,race)}/>
   <small>Để trống để dùng thể lệ mặc định.{cup?' Số người mỗi phòng và phần thưởng tự cập nhật theo cấu hình.':''}</small>
 </label>
}

export function Rules({race,quiz}:{race?:CupInfo;quiz?:RuleData}){
 const ref=useRef<HTMLDialogElement>(null)
 const title=useId()
 return <>
   <button type="button" className="cupInfo" aria-label={race?'Thể lệ Đấu trường':'Thể lệ cuộc thi vui'} aria-haspopup="dialog" onClick={()=>ref.current?.showModal()}><CircleAlert size={22}/></button>
   <dialog ref={ref} className="cupDialog" aria-labelledby={title} onClick={e=>{if(e.target===ref.current)ref.current.close()}}>
     <section><header><h2 id={title}>{race?'Thể lệ · S'+race.season:'Thể lệ cuộc thi vui'}</h2><button type="button" aria-label="Đóng" onClick={()=>ref.current?.close()}><X/></button></header>
       {race&&<p>{roomSizes(race).map((n,i)=>'Vòng '+(i+1)+': '+n+' người/phòng').join(' · ')}</p>}
       <p>{ruleText(!!race,race??quiz)}</p>
       {race&&<strong>Vô địch · {race.cup_sch} Sch + {race.cup_beans} Đậu</strong>}
     </section>
   </dialog>
 </>
}
