import {boardArt, cardDetails, cardFace, pieceArt} from "./art.ts"
import {isSpawnCard, officials, type Card, type Command, type Piece, type Seat} from "../shared/game.ts"
import {field, destinations, opposite, rank, maxHP, power, playable} from "../engine/board.ts"
import {cardTargets,registry} from "../engine/cards/registry.ts"
import {localMatch} from "./local.ts"
import {bindDrag,notice} from "./drag.ts"
import {afterEffects,finishEffects} from "./juice.ts"
import {prepareBoardEffects} from "./leave.ts"

const el = (id:string) => document.getElementById(id)!
const gameOver=document.querySelector<HTMLDialogElement>("#gameOver")!
const nameOf = (sq:number) => (playable(sq) ? " ABCDEF"[sq%8]! + rank(sq) : "edge "+sq)
let match=localMatch()
let view=match.snapshot()
let rotated=false
let page=0

function send(cmd:Command) {
  const response=match.send(view.seat,cmd)
  if (!response.ok) return notice(response.reason)
  const next=match.snapshot()
  const play=prepareBoardEffects(el("board"),response.events,next.board)
  view=next
  page=0
  notice("")
  render()
  play()
  if (view.result) {
    el("winner").textContent=view.result+" wins"
    el("loss").textContent=opposite(view.result)+" lost their last blessed Official."
    afterEffects(()=>gameOver.showModal())
  }
}

function player(id:string,seat:Seat) {
  const p=view.players[seat]
  const rail=el(id)
  const current=(view.result ?? view.active)===seat
  rail.className="player "+seat+(current ? " current" : "")
  rail.setAttribute("aria-label",seat+(current ? (view.result ? " wins" : " to play") : ""))
  rail.innerHTML=`<i aria-hidden="true"></i>
    <span class="power" role="meter" aria-label="${seat} momentum" aria-valuenow="${p.momentum}" aria-valuemin="0" aria-valuemax="120" title="Momentum ${p.momentum}/120">
      <span style="height:${100*p.momentum/120}%"></span>
    </span>
    <span class="stock" title="Deck" aria-label="${p.deckCount} in deck"><svg><use href="#deck"/></svg>${p.deckCount}</span>`
}

const preview=document.querySelector<HTMLDialogElement>("#preview")!
function inspect(art:string,title:string,details:string) {
  el("face").innerHTML=art
  el("details").innerHTML=details
  preview.querySelector("small")!.textContent=title
  preview.showModal()
}
preview.onclose=()=>{
  el("face").replaceChildren()
  el("details").replaceChildren()
}

function inspectPiece(p:Piece,square:number) {
  const stats=p.hp ? p.hp+"/"+maxHP(p)+" HP &middot; "+power(p)+" ATK" :
    "Move forward. Capture diagonally."
  const title=p.statuses.includes("Blessed") ? p.blessing ?? p.kind : p.kind
  const info=[stats,...p.statuses]
  if (p.blessing && !p.statuses.includes("Blessed")) info.push("Blessing: "+p.blessing)
  inspect(boardArt(p),p.owner+" "+title+" / "+nameOf(square),"<p>"+info.join("<br>")+"</p>")
}

function renderBoard() {
  const {active,board,pending,revision}=view
  player("bottom",rotated?"Black":"White")
  player("top",rotated?"White":"Black")
  const grid=el("board")
  grid.replaceChildren()
  const edge=board.some(p=>p?.statuses.includes("Ghost"))
  grid.classList.toggle("expanded",edge)
  const size=edge ? 8 : 6

  for (let i=0;i<size*size;i++) {
    const j=rotated ? size*size-i-1 : i
    const r=(edge?7:6)-Math.floor(j/size), f=j%size+(edge?0:1)
    const sq=r*8+f, p=board[sq]
    const tile=document.createElement("button")
    tile.dataset.square=String(sq)
    tile.className=!playable(sq) ? "edge" : (r+f)%2 ? "light" : "dark"
    if (view.judgements.some(j=>j.square===sq)) tile.classList.add("judgement")
    const targets=destinations(view,active,sq)

    if (pending?.square===sq) tile.classList.add("attacker")
    tile.setAttribute("aria-label",nameOf(sq)+(p?" "+p.owner+" "+p.kind:""))
    if (p) {
      tile.innerHTML=boardArt(p)
      if (p.hp) {
        const health=Math.min(100,100*p.hp/maxHP(p))
        const arc="M77 82 Q109 50 77 18"
        tile.innerHTML+=`<svg class="hp ${p.owner}" viewBox="0 0 100 100" aria-hidden="true">
          <path d="${arc}"/>
          <path d="${arc}" pathLength="100" stroke-dasharray="${health} 100"/>
        </svg>`
        tile.setAttribute("aria-label",tile.getAttribute("aria-label")+" "+p.hp+" HP")
      }
      if (view.result) tile.onclick=()=>inspectPiece(p,sq)
      else bindDrag(tile,{
        art:boardArt(p),targets, attack:pending?.type==="ATTACK" && pending.square===sq,
        inspect:()=>inspectPiece(p,sq),
        invalid:pending ? "Finish the highlighted choice first" : "No legal targets",
        drop:to=>send({type:pending?.type==="ATTACK"?"ATTACK":pending?.type==="MOMENT"?"MOMENT":"MOVE",from:sq,to,revision})
      })
    } else tile.tabIndex=-1
    if (playable(sq) && f===(rotated?6:1)) tile.innerHTML+="<i>"+r+"</i>"
    if (playable(sq) && r===(rotated?6:1)) tile.innerHTML+="<em>"+nameOf(sq)[0]+"</em>"
    grid.append(tile)
  }

}

function render() {
  finishEffects()
  renderBoard()
  const {active,pending,revision}=view
  const enemy=view.players[opposite(active)]
  const backs=el("opponent")
  backs.innerHTML=cardFace().repeat(enemy.handCount)
  backs.style.setProperty("--count",String(Math.max(1,enemy.handCount)))
  const prompt=!pending ? "" : pending.type==="PROMOTE" ? "Drag promotion to "+nameOf(pending.square) :
    pending.type==="ATTACK" ? "Attack · Drag from "+nameOf(pending.square)+" to a target" :
    pending.type==="MOVE" || pending.type==="MOMENT" ? "Drag from "+nameOf(pending.square) :
    (pending.type==="SCRY"?"Draw":"Plan "+(pending.taken+1)+"/"+pending.count)+" / Drag to "+nameOf(pending.square)
  const old=el("phase")
  const badge=old.cloneNode(true) as HTMLButtonElement
  old.replaceWith(badge)
  badge.disabled=!!pending || !!view.result
  badge.classList.remove("draggable")
  if (!badge.disabled) bindDrag(badge,{
    art:'<span class="pass">End Decree</span>',targets:field,invalid:"",
    inspect:()=>notice("Drag this arrow onto the board to end Decree without moving"),
    drop:()=>send({type:"END_DECREE",revision})
  })
  el("hint").textContent=view.result ? view.result+" wins" : prompt
  el("choices").replaceChildren()
  if (pending?.type==="PROMOTE") {
    for (const kind of officials) {
      const button=document.createElement("button")
      const art=pieceArt(kind,active)
      button.innerHTML=art+kind
      bindDrag(button,{art,targets:[pending.square],invalid:prompt,
        inspect:()=>inspect(art,kind,"<p>Drag onto "+nameOf(pending.square)+" to promote.</p>"),
        drop:()=>send({type:"PROMOTE",kind,revision})})
      el("choices").append(button)
    }
  }
  renderHand()
}

function reason(card:Card) {
  if (view.pending) return "Finish the highlighted choice first"
  if (view.supportUsed && registry[card].support) return "Support already used this turn"
  if (isSpawnCard(card))
    return view.phase==="Spawn" ? "Open a home square by moving a pawn" : "Wait for the next Spawn phase"
  return "No valid targets for "+card
}

function renderHand() {
  const {options,hand,revision,pending}=view
  const picking=options.length>0
  const cards=picking ? options : hand
  const pages=Math.ceil(cards.length/5)
  el("prev").hidden=el("next").hidden=pages<=1
  ;(el("prev") as HTMLButtonElement).disabled=page===0
  ;(el("next") as HTMLButtonElement).disabled=page+1>=pages
  const tray=el("hand")
  tray.replaceChildren()
  const slice=cards.slice(page*5,page*5+5)
  tray.style.setProperty("--count",String(Math.max(1,slice.length)))
  for (const [i,card] of slice.entries()) {
    const index=page*5+i
    const button=document.createElement("button")
    button.className="card"
    button.style.setProperty("--tilt",(i-(slice.length-1)/2)*3+"deg")
    button.style.setProperty("--drop",Math.abs(i-(slice.length-1)/2)*4+"%")
    button.setAttribute("aria-label","Inspect "+card)
    button.innerHTML=cardFace(card,view.active)
    if (view.result) {
      button.onclick=()=>inspect(cardFace(card,view.active),card,cardDetails(card))
    } else {
      const targets=picking && pending ? [pending.square] : cardTargets(view,index)
      const help=picking ? "Drag to the highlighted Tactician" : targets.length ?
        card==="Warrant" ? "Drop on a friendly Official to end your turn" : "Drag to a highlighted square" : reason(card)
      bindDrag(button,{art:cardFace(card,view.active),targets,invalid:help,
        inspect:()=>inspect(cardFace(card,view.active),card,cardDetails(card)+"<p>"+help+"</p>"),
        drop:to=>send(picking ? {type:"PICK",index,revision} : {type:"PLAY_CARD",index,to,revision})})
    }
    tray.append(button)
  }
}
el("prev").onclick=()=>{page--;renderHand()}
el("next").onclick=()=>{page++;renderHand()}
el("flip").onclick=()=>{rotated=!rotated;render()}
const dialog=document.querySelector<HTMLDialogElement>("#confirm")!
el("reset").onclick=()=>{dialog.returnValue="";dialog.showModal()}
el("newMatch").onclick=()=>{
  gameOver.close()
  el("reset").click()
}
dialog.onclose=()=>{
  if (dialog.returnValue!=="yes") return
  const preset=(el("preset") as HTMLSelectElement).value
  match=localMatch(preset==="tactics" || preset==="siege" ? preset : "starter")
  view=match.snapshot()
  rotated=false
  page=0
  render()
}
render()
