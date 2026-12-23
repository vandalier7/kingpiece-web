import type {Seat, Position, View, Selection, Command, GameEvent, Square, Piece} from "../shared/game.ts"
import {deal, isOfficial, type RandomIndex} from "./deck.ts"
import {registry, cardTargets} from "./cards/registry.ts"
import {heal} from "./cards/rules.ts"
import {adjacent, playable, field, power, maxHP, destinations, home, opposite, rank, stats, officialTargets, attackTargets} from "./board.ts"

type Player = ReturnType<typeof deal>
export type Match = Position & {players: Record<Seat, Player>}
const seats = ["White", "Black"] as const

export function createMatch(decks: Record<Seat, readonly Selection[]>, random: RandomIndex): Match {
  const board: Position["board"] = Array(64).fill(null)
  for (const owner of seats) {
    for (let file = 1; file <= 6; file++) {
      board[home(owner)*8 + file] = {owner, kind:"Pawn", hp:0, statuses:[]}
    }
  }
  return {
    board, active:"White", revision:0, turn:1, pending:null, result:null, phase:"Spawn", judgements:[],
    players:{White:deal(decks.White, random), Black:deal(decks.Black, random)}
  }
}

export function viewFor(state: Match, seat: Seat): View {
  const {board, active, revision, turn, pending, result, phase, judgements, players} = state
  const counts = (p: Player) => ({handCount:p.hand.length, deckCount:p.pile.length, momentum:p.momentum})
  const {pile,supportUsed}=players[seat]
  let options:View["options"]=[]
  if (active===seat && pending) {
    if (pending.type==="SCRY") options=pile.slice(-pending.count).reverse()
    if (pending.type==="PLAN") options=pile.slice(0,pile.length-pending.taken).reverse()
  }
  return structuredClone({judgements,supportUsed,options,board, active, revision, turn, pending, result, phase,
    seat, hand:players[seat].hand, players:{White:counts(players.White), Black:counts(players.Black)}})
}

function gain(player: Player, amount: number) {
  player.momentum = Math.min(120, player.momentum + amount)
}

// Only a removal can cause a loss. Both sides start without blessed Officials.
function checkLoss(s:Match, removed:Piece, events:GameEvent[]) {
  if (!isOfficial(removed.kind) || !removed.statuses.includes("Blessed")) return
  if (s.board.some(p=>p?.owner===removed.owner && isOfficial(p.kind) && p.statuses.includes("Blessed"))) return
  s.result=opposite(removed.owner)
  s.pending=null
  events.push({type:"GAME_OVER",winner:s.result})
}

function damage(s:Match, square:Square, raw:number, events:GameEvent[], mode:"normal"|"execute"|"cleave"|"decay"|"true"="normal") {
  const p=s.board[square]!
  let hit=raw
  if (mode!=="decay" && mode!=="true") {
    for (const status of p.statuses) {
      if (status==="Guard") hit=Math.max(0,hit-12)
      if (status==="DefenseBreak") hit+=6
    }
  }
  const before=p.hp
  p.hp=Math.max(p.statuses.includes("Endure") ? 1 : 0,p.hp-hit)
  if (mode==="execute" && isOfficial(p.kind) && p.hp<=maxHP(p)*0.12) p.hp=0
  const amount=before-p.hp
  const enemy=s.players[opposite(p.owner)]
  if (isOfficial(p.kind) && mode!=="decay") gain(enemy,mode==="cleave" ? Math.floor(amount/2) : amount)
  if (!p.hp) {
    if (!isOfficial(p.kind) && mode!=="decay") gain(enemy,30)
    s.board[square]=null
  }
  events.push({type:"DAMAGE",square,amount})
  if (!p.hp) checkLoss(s,p,events)
}

function endTurn(s:Match, events:GameEvent[]) {
  if (s.result) return
  s.players[s.active].supportUsed=false
  for (const [i,p] of s.board.entries()) {
    if (!p) continue
    // Warrant and movement locks expire one stack per turnover.
    for (const status of ["WarrantActive","LockedMovement"] as const) {
      const at=p.statuses.indexOf(status)
      if (at>=0) p.statuses.splice(at,1)
    }
    p.statuses=p.statuses.filter(status=>{
      if (status==="Guard" || status==="Endure") return p.owner===s.active
      if (status==="DefenseBreak") return p.owner!==s.active
      return !["Execution","Assault","Exhausted","Cleave","NewlySpawned"].includes(status)
    })
    const decay=p.statuses.filter(x=>x==="Decay").length
    if (decay) damage(s,i,5*decay,events,"decay")
    if (s.result) return
  }
  for (const seat of seats) {
    const player=s.players[seat]
    if (player.momentum===120) {
      player.momentum=0
      player.hand.push("Momentum")
      events.push({type:"DRAW",seat})
    }
  }
  s.active=opposite(s.active)
  s.turn++
  s.phase="Spawn"
  events.push({type:"TURN",active:s.active},{type:"PHASE",phase:"Spawn"})
  const {pile,hand}=s.players[s.active]
  const seers=field.filter(i=>{
    const p=s.board[i]
    return p?.owner===s.active && p.blessing==="Tactician" && p.statuses.includes("Blessed")
  })
  if (seers.length && pile.length>1) {
    s.pending={type:"SCRY",square:seers[0]!,count:Math.min(pile.length,seers.length+1),taken:0}
  } else if (pile.length) {
    hand.push(pile.pop()!)
    events.push({type:"DRAW",seat:s.active})
  }
}

// Resolve in square order. Recheck sight lines after every attack.
function nextAttack(s:Match,events:GameEvent[],start=0) {
  for (let square=start;square<s.board.length;square++) {
    if (!attackTargets(s,square).length) continue
    s.pending={type:"ATTACK",square}
    return
  }
  s.pending=null
  endTurn(s,events)
}

function resolveJudgements(s:Match,events:GameEvent[]) {
  for (const {square,owner} of s.judgements) {
    const p=s.board[square]
    if (owner!==s.active && p && p.kind!=="Pawn") damage(s,square,20,events,"true")
    if (s.result) return
  }
  s.judgements=s.judgements.filter(j=>j.owner===s.active)
}

function beginAttacks(s:Match, events:GameEvent[], captureBy?:number) {
  s.phase="Attack"
  events.push({type:"PHASE",phase:s.phase})
  resolveJudgements(s,events)
  if (s.result) return
  if (captureBy!==undefined && s.board[captureBy]) {
    const p=s.board[captureBy]!
    let retaliation=0
    s.board.forEach((q,from)=>{
      if (q && q.owner!==p.owner && officialTargets(s,from,true).includes(captureBy))
        retaliation+=power(q)
    })
    if (retaliation) {
      p.statuses.push("Exhausted")
      damage(s,captureBy,retaliation,events)
      if (s.result) return
    }
  }
  for (const [from,p] of s.board.entries()) {
    if (!p || p.owner!==s.active || !power(p)) continue
    if (p.statuses.includes("Cleave")) {
      for (const to of field) {
        const q=s.board[to]
        if (adjacent(from,to) && q && q.owner!==p.owner && q.kind!=="Pawn")
          damage(s,to,power(p),events,"cleave")
        if (s.result) return
      }
      p.statuses=p.statuses.filter(x=>x!=="Cleave")
    }
  }
  nextAttack(s,events)
}

function move(s:Match,from:number,to:number,events:GameEvent[]) {
  const p=s.board[from]!, target=s.board[to]
  const mode=s.pending?.type==="MOVE" ? s.pending.card : undefined
  s.pending=null
  const swap=mode==="Castle"
  if (target && !swap) gain(s.players[opposite(target.owner)],target.kind==="Pawn" ? 10 : target.hp)
  if (swap) target!.statuses.push("Exhausted")
  s.board[from]=swap ? target! : null
  s.board[to]=p
  p.moved=true
  if (p.statuses.includes("Ghost")) {
    p.statuses=p.statuses.filter(x=>x!=="Decay")
    if (!playable(to)) p.statuses.push("Decay")
  }
  events.push({type:"MOVED",from,to,captured:swap ? null : target?.kind ?? null})
  if (target && !swap) checkLoss(s,target,events)
  if (s.result) return
  if (p.kind==="Pawn" && rank(to)===home(opposite(p.owner))) {
    s.pending={type:"PROMOTE",square:to}
  } else beginAttacks(s,events,target && !mode && isOfficial(p.kind) ? to : undefined)
}

type Outcome = {ok:true, state:Match, events:GameEvent[]} |
  {ok:false, reason:"STALE" | "GAME_OVER" | "WRONG_PLAYER" | "WRONG_PHASE" | "ILLEGAL" | "INVALID"}

export function executeCommand(state: Match, actor: Seat, cmd: Command): Outcome {
  if (!cmd || !Number.isSafeInteger(cmd.revision)) return {ok:false, reason:"INVALID"}
  if (cmd.revision !== state.revision) return {ok:false, reason:"STALE"}
  if (state.result) return {ok:false, reason:"GAME_OVER"}
  if (state.active !== actor) return {ok:false, reason:"WRONG_PLAYER"}
  const pending=state.pending
  if (state.phase==="Attack" && pending?.type!=="ATTACK") return {ok:false, reason:"WRONG_PHASE"}
  const expected=pending ? (pending.type==="SCRY" || pending.type==="PLAN" ? "PICK" : pending.type)
    : cmd.type==="PLAY_CARD" || cmd.type==="END_DECREE" ? cmd.type : "MOVE"
  if (cmd.type!==expected) return {ok:false, reason:"WRONG_PHASE"}

  const s=structuredClone(state)
  const events:GameEvent[]=[]
  const illegal={ok:false,reason:"ILLEGAL"} as const
  if (cmd.type==="END_DECREE") {
    beginAttacks(s,events)
  } else if (cmd.type==="PLAY_CARD") {
    const {index,to}=cmd
    if (!cardTargets(viewFor(s,actor),index).includes(to)) return illegal
    const player=s.players[actor]
    const card=player.hand.splice(index,1)[0]!
    events.push({type:"PLAYED",card,to,seat:actor})
    const rule=registry[card]
    if (rule.support) player.supportUsed=true
    const next=rule.apply({s,to,p:s.board[to]!,events})
    if (next==="attack") beginAttacks(s,events)
    if (next==="end") { resolveJudgements(s,events); endTurn(s,events) }
  } else if (cmd.type==="PICK") {
    const choice=s.pending
    if (!choice || (choice.type!=="PLAN" && choice.type!=="SCRY") ||
        !Number.isInteger(cmd.index) || !viewFor(s,actor).options[cmd.index]) return illegal
    const {pile,hand}=s.players[actor]
    const [card]=pile.splice(pile.length-choice.taken-1-cmd.index,1)
    if (choice.type==="SCRY") {
      hand.push(card!)
      events.push({type:"DRAW",seat:actor})
      s.pending=null
    } else {
      pile.splice(pile.length-choice.taken,0,card!)
      if (++choice.taken===choice.count) s.pending=null
    }
  } else if (cmd.type==="PROMOTE") {
    if (!isOfficial(cmd.kind) || pending?.type!=="PROMOTE") return illegal
    const {square,labor}=pending
    const owner=s.board[square]!.owner
    s.board[square]=labor ?
      {owner,kind:cmd.kind,hp:35,maxHP:35,attack:12,statuses:["LockedMovement"]} :
      {owner,kind:cmd.kind,hp:stats[cmd.kind].hp,statuses:[]}
    s.pending=null
    events.push({type:"PROMOTED",square,kind:cmd.kind})
    if (!labor) beginAttacks(s,events)
  } else {
    const {from,to}=cmd
    if (!destinations(s,actor,from).includes(to)) return illegal
    const p=s.board[from]!, q=s.board[to]!
    if (cmd.type==="ATTACK") {
      if (pending?.type!=="ATTACK") return illegal
      const amount=Math.floor(power(p)*(p.statuses.includes("Assault") ? 1.5 : 1))
      if (q.owner===actor) heal(q,to,amount,events)
      else damage(s,to,amount,events,p.statuses.includes("Execution") ? "execute" : "normal")
      if (!s.result && pending.previous===undefined && p.kind==="Knight" && p.statuses.includes("Blessed")
          && attackTargets(s,from,to).length) {
        s.pending={type:"ATTACK",square:from,previous:to}
      } else if (!s.result) nextAttack(s,events,from+1)
    } else if (cmd.type==="MOMENT") {
      if (p.kind==="Rook") q.statuses.push("LockedMovement","LockedMovement","DefenseBreak")
      else heal(q,to,Math.floor((maxHP(q)-q.hp)/2),events)
      s.pending=null
    } else move(s,from,to,events)
  }
  s.revision++
  return {ok:true,state:s,events}
}
