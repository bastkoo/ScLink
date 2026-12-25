import './loading.css'

export default function Loading({label='Đang tải'}:{label?:string}){
  const words=label.split(' ')
  return <span role="status" aria-label={label} className="loading">
    <span aria-hidden="true" className="loadingBook"/>
    <span aria-hidden="true" className="loadingText">
      {words.map((word,index)=><span key={index} className="loadingWord">
        {Array.from(word).map((letter,i)=><span key={i} style={{animationDelay:(words.slice(0,index).join('').length+i)*55+'ms'}}>{letter}</span>)}
      </span>)}
      <span className="loadingDots"><i/><i/><i/></span>
    </span>
  </span>
}
