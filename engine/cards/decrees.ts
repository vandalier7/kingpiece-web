import {forceMove, friendly, type Rule} from "./rules.ts"
import {maxHP} from "../board.ts"
import {isOfficial} from "../deck.ts"

export const decrees = {
  "Nobody Move":{
    valid:()=>true,
    apply({s}) {
      for (const p of s.board) if (p && p.owner!==s.active && (isOfficial(p.kind) || p.kind==="Pawn"))
        p.statuses.push("LockedMovement","LockedMovement")
      return "attack"
    }
  },
  Castle:forceMove("Castle"),
  Anathema:forceMove("Anathema"),
  Hijack:forceMove("Hijack"),
  Stronghold:{
    valid:(v,_,p)=>friendly(v,p) && p.kind==="Rook" && (!p.statuses.includes("Blessed") ||
      v.board.filter(q=>friendly(v,q) && q.statuses.includes("Blessed")).length>1),
    apply({s,p,to}) {
      const hp=maxHP(p)+25
      s.board[to]={kind:"Stronghold",owner:s.active,hp,maxHP:hp,statuses:[]}
      return "attack"
    }
  },
  Warrant:{
    valid:(v,_,p)=>friendly(v,p),
    apply({s}) {
      for (const p of s.board) if (p?.owner===s.active && isOfficial(p.kind))
        // Include the current turnover, which Godot runs before granting Warrant.
        p.statuses.push("WarrantActive","WarrantActive","WarrantActive")
      return "end"
    }
  }
} satisfies Record<string,Rule>
