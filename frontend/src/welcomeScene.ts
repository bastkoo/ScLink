const vietnamHour = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', hourCycle: 'h23',
})

export function welcomeScene(date = new Date()){
  const hour = Number(vietnamHour.format(date))
  if(hour >= 5 && hour < 13) return 'morning'
  if(hour >= 13 && hour < 18) return 'afternoon'
  return 'evening'
}
