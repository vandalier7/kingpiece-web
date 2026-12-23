export const JUICE={
  intensity:1,
  movement:{base:0.14,perTile:0.026,max:0.30,settle:0.085,lift:0.08,squash:0.07,swapArc:0.26},
  leave:{tilt:0.11,rise:0.36,degrees:13,height:0.85},
  audio:{volume:0.35,variation:0.06,slide:0.085,tap:0.32,leave:0.12}
}
export const reducedMotion=matchMedia("(prefers-reduced-motion: reduce)")

type Effect={update:(elapsed:number)=>boolean,clear:()=>void}
const effects=new Set<Effect>()
let frame=0, last=0, elapsed=0
let complete:(()=>void)|undefined

export function finishEffects() {
  cancelAnimationFrame(frame)
  frame=0
  for (const effect of effects) effect.clear()
  effects.clear()
  const done=complete
  complete=undefined
  done?.()
}

function tick(now:number) {
  elapsed+=Math.min(.05,Math.max(0,(now-last)/1000))
  last=now
  for (const effect of effects) {
    if (effect.update(elapsed)) {
      effect.clear()
      effects.delete(effect)
    }
  }
  if (effects.size) frame=requestAnimationFrame(tick)
  else finishEffects()
}

export function animate(update:Effect["update"],clear:Effect["clear"]) {
  effects.add({update,clear})
  if (frame) return
  elapsed=0
  last=performance.now()
  frame=requestAnimationFrame(tick)
}

export function afterEffects(done:()=>void) {
  if (effects.size) complete=done
  else done()
}

window.addEventListener("resize",finishEffects)
window.addEventListener("pointerdown",finishEffects,true)
reducedMotion.addEventListener("change",finishEffects)
