import {bless, friendly, heal, type Rule} from "./rules.ts"
import {home, maxHP, rank} from "../board.ts"

export const actions = {
  Kingpiece:{
    valid:(v,to,p)=>friendly(v,p) && rank(to)===home(v.active) && !p.statuses.includes("Blessed"),
    apply({p}) { bless(p) }
  },
  Guard:{
    valid:(v,_,p)=>friendly(v,p),
    apply({p}) { p.statuses.push("Guard") }
  },
  Endure:{
    valid:(v,_,p)=>friendly(v,p) && !p.statuses.includes("Endure"),
    apply({p}) { p.statuses.push("Endure") }
  },
  Mend:{
    valid:(v,_,p)=>friendly(v,p) && p.hp<maxHP(p),
    apply({p,to,events}) { heal(p,to,15,events) }
  },
  Execution:{
    valid:(v,_,p)=>friendly(v,p) && !p.statuses.includes("Ghost"),
    apply({p}) { p.statuses.push("Execution") }
  },
  "Ghost Knight":{
    // The 4.3 card has Action artwork but consumes the Support allowance.
    support:true,
    valid:(v,_,p)=>friendly(v,p) && p.kind==="Knight" && !p.statuses.includes("Ghost"),
    apply({p}) { p.statuses.push("Ghost") }
  },
  "Emergency Cover":{
    valid:(_,__,p)=>!p,
    apply({s,to}) { s.board[to]={owner:s.active,kind:"Wall",hp:50,statuses:["Decay","Decay"]} }
  }
} satisfies Record<string,Rule>
