import {JUICE} from "./juice.ts"

const toggle=document.getElementById("sound")!
let enabled=localStorage.getItem("kingpieceMuted")!=="yes"
let context:AudioContext|undefined
let output:GainNode|undefined

function syncSound() {
  toggle.setAttribute("aria-pressed",String(enabled))
  toggle.title=enabled ? "Mute sound effects" : "Enable sound effects"
  if (output) output.gain.value=enabled ? JUICE.audio.volume*JUICE.intensity : 0
}
syncSound()
toggle.onclick=()=>{
  enabled=!enabled
  localStorage.setItem("kingpieceMuted",enabled?"no":"yes")
  syncSound()
  if (enabled) unlock()
}

function unlock() {
  if (!enabled || !window.AudioContext) return
  try {
    if (!context) {
      context=new AudioContext()
      output=context.createGain()
      output.connect(context.destination)
      syncSound()
    }
    if (context.state==="suspended") void context.resume().catch(()=>{})
  } catch { /* Audio may be unavailable. Keep the board playable. */ }
}
window.addEventListener("pointerdown",unlock,{passive:true})
// Touch and pen can grant audio playback only on release.
window.addEventListener("pointerup",unlock,{capture:true,passive:true})

function pitch() {
  return 1+(Math.random()*2-1)*JUICE.audio.variation
}

// A short, filtered scrape fades away as the piece slows down.
export function slide(seconds:number) {
  if (!enabled || !context || !output) return
  const ctx=context, now=ctx.currentTime
  const noise=ctx.createBuffer(1,Math.ceil(seconds*ctx.sampleRate),ctx.sampleRate)
  const data=noise.getChannelData(0)
  for (let i=0;i<data.length;i++) data[i]=Math.random()*2-1
  const source=ctx.createBufferSource(), band=ctx.createBiquadFilter(), gain=ctx.createGain()
  source.buffer=noise
  band.type="bandpass"
  band.frequency.setValueAtTime(1450*pitch(),now)
  band.frequency.exponentialRampToValueAtTime(420,now+seconds)
  gain.gain.setValueAtTime(0,now)
  gain.gain.linearRampToValueAtTime(JUICE.audio.slide,now+0.018)
  gain.gain.linearRampToValueAtTime(0,now+seconds)
  source.connect(band).connect(gain).connect(output)
  source.start(now)
}

export function liftSound() {
  if (!enabled || !context || !output) return
  const ctx=context, now=ctx.currentTime, tuning=pitch()
  const tone=ctx.createOscillator(), gain=ctx.createGain()
  const end=now+JUICE.leave.rise
  tone.type="sine"
  tone.frequency.setValueAtTime(370*tuning,now)
  tone.frequency.exponentialRampToValueAtTime(740*tuning,end)
  gain.gain.setValueAtTime(0,now)
  gain.gain.linearRampToValueAtTime(JUICE.audio.leave,now+.035)
  gain.gain.exponentialRampToValueAtTime(.0001,end)
  tone.connect(gain).connect(output)
  tone.start(now)
  tone.stop(end)
}

export function land() {
  if (!enabled || !context || !output) return
  const ctx=context, now=ctx.currentTime, tuning=pitch()
  for (const [frequency,volume,duration] of [[310,1,.085],[826,.45,.046],[1720,.22,.022]] as const) {
    const tone=ctx.createOscillator(), gain=ctx.createGain()
    tone.frequency.setValueAtTime(frequency*tuning,now)
    tone.frequency.exponentialRampToValueAtTime(frequency*tuning*.78,now+duration)
    gain.gain.setValueAtTime(0,now)
    gain.gain.linearRampToValueAtTime(JUICE.audio.tap*volume,now+.002)
    gain.gain.exponentialRampToValueAtTime(.0001,now+duration)
    tone.connect(gain).connect(output)
    tone.start(now)
    tone.stop(now+duration)
  }
}
