import test from 'node:test'
import assert from 'node:assert/strict'
import {actionError,message,responseError,statusError,UserError} from './src/uiError.ts'

const show=async(path,errors,status=422)=>message(await responseError(Response.json({
  message:'Private server message',errors
},{status}),path))

test('login and password confirmation give actionable feedback',async()=>{
  assert.match(await show('auth/login',{login:['Tên đăng nhập, email hoặc mật khẩu không đúng, hoặc tài khoản đã bị khóa.']}),/mật khẩu không đúng/)
  assert.equal(await show('auth/confirm',{current_password:['Mật khẩu chưa đúng.']}),'Mật khẩu chưa đúng.')
  assert.equal(await show('auth/register',{email:['Email đã được đăng ký.']}),'Email đã được đăng ký.')
  assert.equal(await show('auth/register',{password:['Mật khẩu xác nhận chưa khớp.']}),'Mật khẩu xác nhận chưa khớp.')
})

test('business rules, invalid fields, permissions and session errors',async()=>{
  assert.equal(await show('me/pet',{amount:['Bạn không đủ Đậu.']}),'Bạn không đủ Đậu.')
  assert.equal(await show('admin/competitions',{questions:['Chưa có câu hỏi ở vòng 2.']}),'Chưa có câu hỏi ở vòng 2.')
  assert.equal(await show('posts',{content:['The content field is required.']}),'Vui lòng bổ sung nội dung.')
  for(const status of [400,401,403,404,409,413,419,422,423,429]){
    assert.notEqual(message(statusError(status,'posts')),actionError)
  }
  assert.match(message(statusError(403,'me/messages/to/1')),/chặn/)
  assert.equal(message(new UserError('Hãy chọn lớp.')),'Hãy chọn lớp.')
})

test('internal errors and invalid response bodies stay private',async()=>{
  for(const status of [500,502,503,504]){
    assert.equal(await show('auth/login',{login:['Chi tiết lỗi nội bộ']},status),actionError)
  }
  assert.equal(await show('posts',{images:['Máy chủ chưa cấu hình Cloudinary.']}),actionError)
  assert.equal(await show('posts',{content:['Lỗi SQLSTATE 25P02']}),actionError)
  assert.equal(message(await responseError(new Response('<html>',{status:502}),'posts')),actionError)
  assert.equal(message(new Error('private')),actionError)
})
