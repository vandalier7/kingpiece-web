import type {GameEvent,Position} from "../shared/game.ts"
import {animate,JUICE,reducedMotion} from "./juice.ts"
import {playMovement} from "./movement.ts"
import {liftSound} from "./sound.ts"

// Save the outgoing artwork before render replaces the board. A capture and
// lethal retaliation can remove two different pieces on the same square.
export function prepareBoardEffects(board:HTMLElement,events:GameEvent[],next:Position["board"]) {
  const move=events.find(e=>e.type==="MOVED")
  const exits=new Map<number,{art:HTMLElement,rect:DOMRect}>()
  function remember(from:number,at=from) {
    const art=board.querySelector<HTMLElement>(`[data-square="${from}"] .piece`)
    const tile=board.querySelector<HTMLElement>(`[data-square="${at}"]`)
    if (art && tile) exits.set(from,{art:art.cloneNode(true) as HTMLElement,rect:tile.getBoundingClientRect()})
  }
  if (move?.captured) remember(move.to)
  for (const e of events) {
    if (e.type!=="DAMAGE" || next[e.square]) continue
    const from=move && e.square===move.to ? move.from :
      move && e.square===move.from ? move.to : e.square
    remember(from,e.square)
  }
  return ()=>{
    const fallen=move && !next[move.to] ? exits.get(move.from)?.art : undefined
    const duration=move ? playMovement(board,move.from,move.to,fallen) : 0
    if (!exits.size || JUICE.intensity<=0) return
    if (reducedMotion.matches) return liftSound()
    const {tilt,rise,degrees,height}=JUICE.leave
    let sounded=false
    for (const {art,rect} of exits.values()) {
      const delay=art===fallen ? duration : 0
      const sprite=document.createElement("div")
      sprite.className="departing"
      sprite.setAttribute("aria-hidden","true")
      Object.assign(sprite.style,{left:rect.x+"px",top:rect.y+"px",width:rect.width+"px",
        height:rect.height+"px",opacity:delay?"0":"1"})
      sprite.append(art)
      document.body.append(sprite)
      animate(elapsed=>{
        const time=elapsed-delay
        if (time<0) return false
        const lean=1-(1-Math.min(1,time/tilt))**3
        const t=Math.min(1,Math.max(0,(time-tilt)/rise))
        if (t>0 && !sounded) { liftSound(); sounded=true }
        const y=height*rect.height*JUICE.intensity*(1-(1-t)**2)
        sprite.style.transform=`translateY(${-y}px) rotate(${lean*degrees*JUICE.intensity}deg)`
        sprite.style.opacity=String(1-t*t*(3-2*t))
        return t===1
      },()=>sprite.remove())
    }
  }
}
