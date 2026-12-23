import './roleLabel.css'

export default function RoleLabel({role}:{role?:string|null}){
 if(!role||!['Admin','Manager','CTV'].includes(role))return null
 return <span className="roleLabel" data-role={role} title={role==='CTV'?'Cộng tác viên':role}>{role}</span>
}
