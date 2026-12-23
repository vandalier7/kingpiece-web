import type {Official, Piece, Position, Seat, Square} from "../shared/game.ts"
import {isOfficial} from "./deck.ts"

export const rank = (square: Square) => Math.floor(square / 8)
export const home = (seat: Seat) => seat === "White" ? 1 : 6
export const opposite = (seat: Seat) => seat === "White" ? "Black" : "White"
export const stats = {
  Bishop:{hp:75, attack:20}, Knight:{hp:65, attack:24}, Rook:{hp:90, attack:16},
  Pillbox:{hp:80,attack:12}, Stronghold:{hp:115,attack:16}, Wall:{hp:50,attack:0}, Pawn:{hp:0,attack:0}
}
export const maxHP = (p:Piece) => p.maxHP ?? stats[p.kind].hp
export const power = (p:Piece) => p.attack ?? stats[p.kind].attack
export const adjacent = (a:number,b:number) =>
  a !== b && Math.abs(rank(a)-rank(b)) <= 1 && Math.abs(a%8-b%8) <= 1
export function playable(square: number) {
  return Number.isInteger(square) && rank(square) >= 1 && rank(square) <= 6
    && square % 8 >= 1 && square % 8 <= 6
}
export const field = Array.from({length:64},(_,i)=>i).filter(playable)
type Step = [number,number]
const directions: Record<Official, Step[]> = {
  Rook:[[1,0],[-1,0],[0,1],[0,-1]],
  Bishop:[[1,1],[1,-1],[-1,1],[-1,-1]],
  Knight:[[1,2],[1,-2],[-1,2],[-1,-2],[2,1],[2,-1],[-2,1],[-2,-1]]
}

export function officialTargets(s:Position, from:Square, attack:boolean, anathema=false) {
  const p = s.board[from]
  const targets: Square[] = []
  if (!p || attack && p.statuses.includes("NewlySpawned")) return targets
  if (attack && (p.kind === "Pillbox" || p.kind === "Stronghold")) {
    return field.filter(to=>{
      const q=s.board[to]
      return q && q.owner!==p.owner && q.kind!=="Pawn" && (adjacent(from,to) ||
        p.kind==="Stronghold" && Math.abs(rank(from)-rank(to))+Math.abs(from%8-to%8)===2)
    })
  }
  if (!isOfficial(p.kind)) return targets
  const edge = !attack && p.kind==="Knight" && p.statuses.includes("Ghost")
  for (const [dr,df] of directions[anathema ? "Rook" : p.kind]) {
    let r=rank(from), f=from%8
    do {
      r+=dr
      f+=df
      if (r<0 || r>7 || f<0 || f>7) break
      const to=r*8+f
      if (!edge && !playable(to)) break
      const q=s.board[to]
      if (!q) {
        if (!attack) targets.push(to)
      } else {
        const eligible = attack ? q.kind!=="Pawn"
          : !anathema && (q.kind==="Pawn" || isOfficial(q.kind) && p.statuses.includes("WarrantActive"))
        if (eligible && q.owner!==p.owner) targets.push(to)
        break
      }
    } while (p.kind!=="Knight")
  }
  if (attack && p.kind==="Bishop" && p.blessing!=="Tactician" && p.statuses.includes("Blessed")) {
    for (const to of field) {
      const q=s.board[to]
      if (q?.owner===p.owner && adjacent(from,to) && isOfficial(q.kind) && q.hp<maxHP(q)) targets.push(to)
    }
  }
  return targets
}

export function moves(s:Position, from:number, mode?:"Hijack"|"Castle"|"Anathema"):number[] {
  const p=s.board[from]
  if (!p || p.statuses.includes("LockedMovement")) return []
  if (mode==="Castle") return field.filter(to=>{
    const q=s.board[to]
    return from!==to && q?.owner===p.owner && isOfficial(q.kind) &&
      (rank(from)===rank(to) || from%8===to%8)
  })
  if (p.kind!=="Pawn") return officialTargets(s,from,false,mode==="Anathema")
  const step=p.owner==="White" ? 8 : -8
  const next=from+step
  const result:number[]=[]
  if (playable(next) && !s.board[next]) {
    result.push(next)
    if (rank(from)===home(p.owner) && !s.board[next+step]) result.push(next+step)
  }
  for (const to of [next-1,next+1]) {
    const q=s.board[to]
    if (playable(to) && q && q.owner!==p.owner && (q.kind==="Pawn" || isOfficial(q.kind))) result.push(to)
  }
  return result
}

export function momentTargets(s:Position, from:number) {
  const p=s.board[from]
  if (!p || !p.statuses.includes("Blessed") || p.owner!==s.active) return []
  if (p.kind==="Knight" || p.blessing==="Tactician") return [from]
  return field.filter(to=>{
    const q=s.board[to]
    if (!q || !isOfficial(q.kind) && q.kind!=="Pawn") return false
    if (p.kind==="Rook") return q.owner!==p.owner && moves(s,to).length>0
    return q.owner===p.owner && q.hp<maxHP(q)
  })
}

export function attackTargets(s:Position, from:Square, previous?:Square) {
  const p=s.board[from]
  if (s.phase!=="Attack" || !p || p.owner!==s.active || !power(p) || p.statuses.includes("Exhausted")) return []
  return officialTargets(s,from,true).filter(to=>to!==previous)
}

export function destinations(s:Position, seat:Seat, from:Square):Square[] {
  if (s.result || s.active!==seat || !Number.isInteger(from)) return []
  const p=s.board[from]
  if (!p || !playable(from) && !p.statuses.includes("Ghost")) return []
  if (s.pending) {
    if (s.pending.square!==from) return []
    if (s.pending.type==="ATTACK") return attackTargets(s,from,s.pending.previous)
    if (s.pending.type==="MOVE") return moves(s,from,s.pending.card)
    if (s.pending.type==="MOMENT") return momentTargets(s,from)
    return []
  }
  if (p.owner!==seat) return []
  if (s.phase==="Attack") return []
  return moves(s,from)
}
