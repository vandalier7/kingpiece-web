import {startDrag} from "./startDrag.ts"

export type Drag = {
  art:string
  targets:number[]
  inspect:()=>void
  drop:(square:number)=>void
  invalid:string
  attack?:boolean
}
let side=localStorage.getItem("dragSide")==="right" ? 1 : -1
const control=document.getElementById("side")!
function label() {
  control.textContent=side===1 ? "R" : "L"
  control.setAttribute("aria-label","Drag offset: "+(side===1?"right":"left")+". Switch side")
}
label()
control.onclick=()=>{
  side=-side
  localStorage.setItem("dragSide",side===1?"right":"left")
  label()
  notice("Drag offset "+(side===1 ? "right" : "left"))
}
const message=document.getElementById("notice")!
let timeout=0
export function notice(text:string) {
  clearTimeout(timeout)
  message.textContent=text
  message.hidden=!text
  timeout=window.setTimeout(()=>message.hidden=true,2300)
}

let busy=false
export function bindDrag(button:HTMLButtonElement, drag:Drag) {
  button.classList.add("draggable")
  button.ondragstart=()=>false
  button.oncontextmenu=e=>e.preventDefault()
  button.onclick=e=>{ if (e.detail===0 && !busy) drag.inspect() }
  button.onpointerdown=e=>{
    if (!e.isPrimary || busy || e.button!==0) return
    busy=true
    startDrag(button,e,drag,side,()=>{busy=false})
  }
}
