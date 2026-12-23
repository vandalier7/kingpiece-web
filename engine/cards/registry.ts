import type {Card, View} from "../../shared/game.ts"
import {field} from "../board.ts"
import {spawn, type Rule} from "./rules.ts"
import {actions} from "./actions.ts"
import {support} from "./support.ts"
import {decrees} from "./decrees.ts"

export const registry: Record<Card,Rule> = {
  Cleric:spawn("Cleric"), Tactician:spawn("Tactician"),
  Lancer:spawn("Lancer"), Bastion:spawn("Bastion"),
  ...actions, ...support, ...decrees
}

export function cardTargets(v:View,index:number):number[] {
  if (!Number.isInteger(index) || v.pending || v.result || v.phase==="Attack" || v.active!==v.seat) return []
  const card=v.hand[index]
  if (!card) return []
  const rule=registry[card]
  if (rule.support && v.supportUsed) return []
  return field.filter(to=>rule.valid(v,to,v.board[to] ?? null))
}
