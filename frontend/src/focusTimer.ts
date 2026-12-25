export function phaseAt(elapsed:number,study:number,rest:number,count:number){
 const cycle=study+rest
 const round=Math.min(count,Math.floor(elapsed/cycle)+1)
 const offset=elapsed-(round-1)*cycle
 const done=round===count&&offset>=study
 const resting=!done&&offset>=study
 const duration=resting?rest:study
 const left=done?0:Math.ceil(duration-offset+(resting?study:0))
 return {round,done,resting,left,duration}
}

