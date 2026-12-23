import {notice, type Drag} from "./drag.ts"

function aimAttack(source:HTMLButtonElement) {
  const rect=source.getBoundingClientRect()
  const cx=rect.left+rect.width/2, cy=rect.top+rect.height/2
  const arrow=document.querySelector<SVGPathElement>("#attackArrow path")!
  const size=Math.min(12,rect.width*.18)
  return (x:number,y:number)=>{
    const dx=x-cx, dy=y-cy
    const length=Math.hypot(dx,dy)
    const w=Math.min(size,length/3)
    const neck=length-2*w
    const shaft=w*.32
    arrow.setAttribute("transform",`translate(${cx} ${cy}) rotate(${Math.atan2(dy,dx)*180/Math.PI})`)
    arrow.setAttribute("d",`M0 ${-shaft}H${neck}V${-w}L${length} 0 ${neck} ${w}V${shaft}H0Z`)
  }
}

export function startDrag(source:HTMLButtonElement, start:PointerEvent, drag:Drag, side:number, done:()=>void) {
  const threshold=start.pointerType==="mouse" ? 4 : 7
  const layer=document.getElementById("drag")!
  const sprite=document.getElementById("floating")!
  const pointer=document.getElementById("pointer")!
  pointer.style.transformOrigin="9px 1px"
  const tiles=Array.from(document.querySelectorAll<HTMLButtonElement>("#board button"))
  const id=start.pointerId
  const attack=drag.attack ? aimAttack(source) : null
  source.setPointerCapture(id)
  let dragging=false, finished=false
  let hovered:HTMLButtonElement|undefined

  function move(e:PointerEvent) {
    if (e.pointerId!==id) return
    if (!dragging) {
      if (Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)<threshold) return
      dragging=true
      notice("")
      if (attack) layer.classList.add("attacking")
      else {
        source.classList.add("dragging")
        sprite.innerHTML=drag.art
        const tile=tiles[0]!.getBoundingClientRect().width
        const original=source.querySelector(".piece")?.getBoundingClientRect().width ?? tile
        const width=sprite.querySelector(".face") ? Math.min(source.offsetWidth,Math.floor(tile*4/3)) :
          sprite.querySelector(".piece") ? Math.min(original,tile*.9) : tile*1.5
        sprite.style.width=width+"px"
      }
      layer.hidden=false
      document.body.classList.add("aiming")
      for (const tile of tiles) {
        if (drag.targets.includes(Number(tile.dataset.square))) tile.classList.add("legal")
      }
      if (!drag.targets.length) notice(drag.invalid)
    }
    if (attack) {
      attack(e.clientX,e.clientY)
      aim(e.clientX,e.clientY)
      return
    }
    const width=sprite.offsetWidth, height=sprite.offsetHeight
    // Ease the offset near the edges so every outer square stays reachable.
    const room=side===1 ? innerWidth-e.clientX : e.clientX
    const offset=Math.min(width+16,room/2)
    const x=Math.max(9,Math.min(innerWidth-9,e.clientX+side*offset))
    const y=Math.max(2,e.clientY-Math.min(height/2+28,(innerHeight-e.clientY)/2))
    // Keep the tip just beyond the leading corner of the dragged piece.
    const cx=x-side*(width/2+7)
    const cy=y+height/2+7
    const left=cx-width/2, top=cy-height/2
    sprite.style.transform="translate("+left+"px,"+top+"px)"
    // Keep the arrow at its native size, pointing outward from the piece.
    const angle=Math.atan2(x-cx,cy-y)
    pointer.style.transform=`translate(${x-9}px,${y-1}px) rotate(${angle}rad)`
    aim(x,y)
  }
  function aim(x:number,y:number) {
    const hit=document.elementFromPoint(x,y)?.closest<HTMLButtonElement>("#board button")
    hovered?.classList.remove("aim")
    hovered=hit ?? undefined
    hovered?.classList.add("aim")
    layer.classList.toggle("valid",!!hovered?.classList.contains("legal"))
  }
  function finish(e?:PointerEvent) {
    if (finished || e && e.pointerId!==id) return
    finished=true
    if (e) move(e)
    const target=hovered?.classList.contains("legal") ? Number(hovered.dataset.square) : undefined
    source.removeEventListener("pointermove",move)
    source.removeEventListener("pointerup",finish)
    source.removeEventListener("pointercancel",cancel)
    source.removeEventListener("lostpointercapture",cancel)
    window.removeEventListener("blur",cancel)
    window.removeEventListener("resize",cancel)
    window.removeEventListener("keydown",key)
    if (source.hasPointerCapture(id)) source.releasePointerCapture(id)
    source.classList.remove("dragging")
    document.body.classList.remove("aiming")
    layer.hidden=true
    layer.classList.remove("attacking","valid")
    sprite.replaceChildren()
    for (const tile of tiles) tile.classList.remove("aim","legal")
    done()
    if (!e) return
    if (!dragging) drag.inspect()
    else if (target!==undefined) drag.drop(target)
    else if (!drag.targets.length) notice(drag.invalid)
  }
  function cancel() { finish() }
  function key(e:KeyboardEvent) { if (e.key==="Escape") cancel() }
  source.addEventListener("pointermove",move)
  source.addEventListener("pointerup",finish)
  source.addEventListener("pointercancel",cancel)
  source.addEventListener("lostpointercapture",cancel)
  window.addEventListener("blur",cancel)
  window.addEventListener("resize",cancel)
  window.addEventListener("keydown",key)
}
