export const actionError='Lỗi trong quá trình thực hiện, vui lòng thử lại sau!'

// Only display errors deliberately created for the UI, never raw exception text.
export class UserError extends Error {}
export function message(error:unknown){
  return error instanceof UserError ? error.message : actionError
}

export async function requestApi(url:string,init:RequestInit){
  try{return await fetch(url,init)}
  catch(error){
    if(init.signal?.aborted)throw error
    if(error instanceof TypeError)throw new UserError('Không kết nối được với SchoLink. Hãy kiểm tra mạng rồi thử lại.')
    throw error
  }
}

export function statusError(status:number,path:string){
  const chat=path.startsWith('me/messages/to/')
  const auth=path==='auth/login'||path==='auth/register'
  switch(status){
    case 400:return new UserError('Thông tin gửi lên chưa hợp lệ. Hãy kiểm tra lại các mục đã nhập.')
    case 401:return new UserError('Vui lòng đăng nhập để tiếp tục.')
    case 403:return new UserError(chat?'Bạn không thể nhắn tin trong cuộc trò chuyện này. Hãy kiểm tra trạng thái chặn.':'Bạn không có quyền thực hiện thao tác này.')
    case 404:return new UserError('Nội dung này không còn khả dụng. Hãy tải lại trang.')
    case 409:return new UserError(auth?'Bạn đã đăng nhập. Hãy tải lại trang để cập nhật tài khoản.':
      path==='me/pet'?'Thú cưng đã thay đổi. Hãy tải lại danh sách và chọn lại.':
      'Dữ liệu đã thay đổi. Hãy tải lại trang và kiểm tra trước khi thử lại.')
    case 413:return new UserError('Tệp tải lên quá lớn. Hãy giảm dung lượng hoặc chọn ít tệp hơn.')
    case 419:return new UserError('Phiên làm việc đã thay đổi hoặc hết hạn. Hãy tải lại trang rồi thử lại.')
    case 422:return new UserError(chat?'Hãy kiểm tra nội dung tin nhắn và người nhận.':'Thông tin chưa hợp lệ. Hãy kiểm tra lại các mục đã nhập.')
    case 423:return new UserError('Vui lòng xác nhận lại mật khẩu để tiếp tục.')
    case 429:return new UserError(auth?'Bạn đã thử quá nhiều lần. Vui lòng đợi một phút rồi thử lại.':'Bạn thao tác quá nhanh. Hãy đợi một chút rồi thử lại.')
    default:return new Error(actionError)
  }
}

const fields:Record<string,string>={
  login:'tên đăng nhập hoặc email',email:'email',password:'mật khẩu',username:'tên đăng nhập',
  current_password:'mật khẩu hiện tại',content:'nội dung',title:'tiêu đề',name:'tên',
  grade:'lớp',subject_code:'môn học',images:'ảnh đính kèm',avatar:'ảnh đại diện',cover_image:'ảnh bìa',
  questions:'câu hỏi',answers:'đáp án',options:'lựa chọn',amount:'số lượng',description:'mô tả',
  starts_at:'thời gian bắt đầu',ends_at:'thời gian kết thúc',display_until:'ngày kết thúc hiển thị',
  logo:'logo',full_name:'họ và tên',birthday:'ngày sinh',reason:'lý do báo cáo',roles:'vai trò',
}

export async function responseError(response:Response,path:string){
  if(response.status!==422)return statusError(response.status,path)
  // Laravel validation errors are grouped by field. Ignore the raw top-level message.
  const data=await response.json().catch(()=>null)
  const errors=data?.errors
  if(!errors||typeof errors!=='object'||Array.isArray(errors))return statusError(422,path)
  for(const [key,values] of Object.entries(errors)){
    const text=Array.isArray(values)&&typeof values[0]==='string'?values[0].trim():''
    if(!text)continue
    if(text.length>320||/cloudinary|sqlstate|exception|stack trace|redis|https?:|[<>\\]|\.php\b|máy chủ|api[_ -]?key|token|password=|postgres/i.test(text))return new Error(actionError)
    if(path==='auth/login'&&key==='login'&&!/required|max:|characters/i.test(text))
      return new UserError('Tên đăng nhập, email hoặc mật khẩu không đúng, hoặc tài khoản đã bị khóa. Hãy kiểm tra lại.')
    if(/[À-žẠ-ỹƠơƯư]/u.test(text)&&!/^The /i.test(text))return new UserError(text)
    const label=key.split('.').reverse().map(part=>fields[part]).find(Boolean)
    if(!label)continue
    if(/required/i.test(text))return new UserError('Vui lòng bổ sung '+label+'.')
    if(/already been taken/i.test(text))return new UserError('Thông tin '+label+' đã được sử dụng. Hãy chọn giá trị khác.')
    if(/confirmation.*match/i.test(text))return new UserError('Mật khẩu xác nhận chưa khớp.')
    const limit=text.match(/(at least|greater than|more than) (\d+) characters/i)
    if(limit)return new UserError('Độ dài '+label+(/at least/i.test(limit[1])?' tối thiểu ':' tối đa ')+limit[2]+' ký tự.')
    return new UserError('Vui lòng kiểm tra lại '+label+'.')
  }
  return statusError(422,path)
}
