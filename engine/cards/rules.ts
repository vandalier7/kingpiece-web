import type {Blessing, GameEvent, Piece, View} from "../../shared/game.ts"
import {spawnBase} from "../../shared/game.ts"
import {home, maxHP, moves, rank, stats} from "../board.ts"
import {isOfficial} from "../deck.ts"
import type {Match} from "../match.ts"

export type Context = {s:Match, to:number, p:Piece, events:GameEvent[]}
export type Rule = {
  support?:boolean
  valid:(v:View, to:number, p:Piece|null)=>boolean
  apply:(ctx:Context)=>void|"attack"|"end"
}
export const friendly = (v:View,p:Piece|null):p is Piece =>
  !!p && p.owner===v.active && isOfficial(p.kind)

export function bless(p:Piece) {
  p.statuses.push("Blessed")
  p.blessing ??= p.kind==="Rook" ? "Bastion" : p.kind==="Knight" ? "Lancer" : "Cleric"
  if (p.blessing==="Bastion") {
    const hp=maxHP(p)
    p.maxHP=hp+30
    p.hp=Math.floor(p.hp*p.maxHP/hp)
  }
}
export function spawn(name:Blessing):Rule {
  return {
    valid:(v,to,p)=>v.phase==="Spawn" && rank(to)===home(v.active) && !p,
    apply({s,to,events}) {
      const kind=spawnBase[name]
      const piece:Piece={kind,owner:s.active,blessing:name,hp:stats[kind].hp,statuses:["NewlySpawned"]}
      const player=s.players[s.active]
      if (player.firstSpawn) bless(piece)
      player.firstSpawn=false
      s.board[to]=piece
      s.phase="Decree"
      events.push({type:"PHASE",phase:s.phase})
    }
  }
}

export function forceMove(card:"Castle"|"Anathema"|"Hijack"):Rule {
  return {
    valid:(v,to,p)=>!!p && (card==="Hijack" ? p.owner!==v.active :
      p.owner===v.active && p.kind===(card==="Castle" ? "Rook" : "Bishop")) &&
      moves(v,to,card).length>0,
    apply({s,to}) { s.pending={type:"MOVE",square:to,card} }
  }
}
export function heal(p:Piece, square:number, amount:number, events:GameEvent[]) {
  const restored=Math.min(amount,maxHP(p)-p.hp)
  p.hp+=restored
  events.push({type:"HEAL",square,amount:restored})
}
