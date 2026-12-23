import {JUICE,reducedMotion,animate} from "./juice.ts"
import {slide,land} from "./sound.ts"

const motion=JUICE.movement
type Traveler={tile:HTMLElement, sprite:HTMLElement, dx:number, dy:number}
const travelers:Traveler[]=[]
function finishMovement() {
  for (const {tile,sprite} of travelers) {
    tile.classList.remove("in-transit")
    sprite.remove()
  }
  travelers.length=0
}

// The board already contains the confirmed position. Only animate copies of
// its artwork so the next input always acts on the current game state.
function travel(board:HTMLElement,origin:HTMLElement,tile:HTMLElement) {
  if (!tile.querySelector(".piece")) return
  const sprite=document.createElement("div")
  sprite.className="traveler"
  sprite.setAttribute("aria-hidden","true")
  for (const art of tile.querySelectorAll(".piece,.hp")) sprite.append(art.cloneNode(true))
  const bounds=board.getBoundingClientRect()
  const a=origin.getBoundingClientRect(), b=tile.getBoundingClientRect()
  Object.assign(sprite.style,{
    left:(a.left-bounds.left)+"px",top:(a.top-bounds.top)+"px",
    width:b.width+"px",height:b.height+"px"
  })
  board.append(sprite)
  tile.classList.add("in-transit")
  travelers.push({tile,sprite,dx:b.left-a.left,dy:b.top-a.top})
}

export function playMovement(board:HTMLElement,from:number,to:number,fallen?:HTMLElement) {
  if (JUICE.intensity<=0) return 0
  const origin=board.querySelector<HTMLElement>(`[data-square="${from}"]`)
  const target=board.querySelector<HTMLElement>(`[data-square="${to}"]`)
  if (!origin || !target || reducedMotion.matches) { land(); return 0 }
  // A capturer can die immediately to retaliation.
  if (fallen) target.append(fallen)
  travel(board,origin,target)
  fallen?.remove()
  // Castle is the only move that leaves a piece on the original square.
  travel(board,target,origin)
  if (!travelers.length) { land(); return 0 }
  const tile=target.getBoundingClientRect().width
  const {dx,dy}=travelers[0]!
  const distance=Math.hypot(dx,dy)
  const duration=Math.min(motion.max,motion.base+motion.perTile*distance/tile)
  const arc=travelers.length===2 ? tile*motion.swapArc*JUICE.intensity : 0
  let landed=false
  slide(duration)
  animate(elapsed=>{
    const t=Math.min(1,elapsed/duration)
    const progress=1-(1-t)**3
    const lift=Math.sin(Math.PI*progress)
    const settle=Math.max(0,Math.min(1,(elapsed-duration)/motion.settle))
    const squash=Math.sin(Math.PI*settle)*motion.squash*JUICE.intensity
    const zoom=1+lift*motion.lift*JUICE.intensity
    for (const {sprite,dx,dy} of travelers) {
      const bend=arc*lift/(distance || 1)
      const x=dx*progress-dy*bend, y=dy*progress+dx*bend
      sprite.style.transform=`translate(${x}px,${y}px) scale(${zoom+squash},${zoom-squash})`
    }
    if (t===1 && !landed) {
      landed=true
      land()
    }
    return settle===1
  },finishMovement)
  return duration+motion.settle
}
