export const officials = ["Bishop", "Knight", "Rook"] as const
export type Official = typeof officials[number]
export const spawnCards = ["Cleric", "Tactician", "Lancer", "Bastion"] as const
export type Blessing = typeof spawnCards[number]
export const spawnBase: Record<Blessing, Official> = {
  Cleric:"Bishop", Tactician:"Bishop", Lancer:"Knight", Bastion:"Rook"
}
export function isSpawnCard(name: unknown): name is Blessing {
  return spawnCards.some(card => card === name)
}
export const selectable = [...spawnCards, "Anathema", "Castle", "Warrant", "Stronghold",
  "Hijack", "Pawn Labor", "Assault", "Pillbox", "Demolition", "Guard", "Mend",
  "Execution", "Emergency Cover", "Endure", "Ghost Knight", "Judgement", "Nobody Move"] as const
export type Selection = typeof selectable[number]
export type Card = Selection | "Kingpiece" | "Momentum"
export type Seat = "White" | "Black"
export type Square = number // rank * 8 + file, from White's side
export type Piece = {
  blessing?: Blessing
  kind: Official | "Pawn" | "Wall" | "Pillbox" | "Stronghold"
  owner: Seat
  hp: number
  maxHP?: number
  attack?: number
  moved?: boolean
  statuses: ("LockedMovement" | "Decay" | "Exhausted" | "Blessed" | "WarrantActive" | "NewlySpawned" | "Ghost" | "Guard" | "Endure" | "Assault" | "Execution" | "Cleave" | "DefenseBreak")[]
}
export type Position = {
  board: (Piece | null)[]
  active: Seat
  turn: number
  revision: number
  phase: "Spawn" | "Decree" | "Attack"
  pending: {type:"PROMOTE", square:Square, labor?:boolean}
    | {type:"ATTACK", square:Square, previous?:Square}
    | {type:"MOVE", square:Square, card:"Castle"|"Hijack"|"Anathema"}
    | {type:"MOMENT", square:Square}
    | {type:"SCRY"|"PLAN", square:Square, count:number, taken:number} | null
  judgements: {square:Square, owner:Seat}[]
  result: Seat | null
}
export type View = Position & {
  seat: Seat
  hand: Card[]
  options: Card[]
  supportUsed: boolean
  players: Record<Seat, {handCount:number, deckCount:number, momentum:number}>
}
export type Command = {revision:number} & (
  | {type:"MOVE", from:Square, to:Square}
  | {type:"ATTACK", from:Square, to:Square}
  | {type:"PLAY_CARD", index:number, to:Square}
  | {type:"END_DECREE"}
  | {type:"PICK", index:number}
  | {type:"MOMENT", from:Square, to:Square}
  | {type:"PROMOTE", kind:Official}
)
export type GameEvent =
  | {type:"GAME_OVER",winner:Seat}
  | {type:"PLAYED", card:Card, to:Square, seat:Seat}
  | {type:"HEAL", square:Square, amount:number}
  | {type:"MOVED", from:Square, to:Square, captured:Piece["kind"] | null}
  | {type:"PROMOTED", square:Square, kind:Official}
  | {type:"DAMAGE", square:Square, amount:number}
  | {type:"PHASE", phase:Position["phase"]}
  | {type:"TURN", active:Seat}
  | {type:"DRAW", seat:Seat}

