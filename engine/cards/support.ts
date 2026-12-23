import {friendly, type Rule} from "./rules.ts"
import {momentTargets} from "../board.ts"
import {isOfficial} from "../deck.ts"

export const support = {
  Judgement:{
    support:true, valid:()=>true,
    apply({s,to,events}) {
      s.judgements.push({square:to,owner:s.active})
      s.phase="Decree"
      events.push({type:"PHASE",phase:s.phase})
    }
  },
  Assault:{
    support:true, valid:(v,_,p)=>friendly(v,p),
    apply({p}) { p.statuses.push("Assault") }
  },
  "Pawn Labor":{
    support:true, valid:(v,_,p)=>p?.owner===v.active && p.kind==="Pawn" && !!p.moved,
    apply({s,to}) { s.pending={type:"PROMOTE",square:to,labor:true} }
  },
  Pillbox:{
    support:true, valid:(v,_,p)=>p?.owner===v.active && p.kind==="Pawn",
    apply({s,to}) { s.board[to]={kind:"Pillbox",owner:s.active,hp:80,statuses:[]} }
  },
  Demolition:{
    support:true, valid:(_,__,p)=>!!p && !isOfficial(p.kind) && p.kind!=="Pawn",
    apply({s,p,to,events}) {
      const amount=Math.min(p.hp,50)
      p.hp-=amount
      events.push({type:"DAMAGE",square:to,amount})
      if (!p.hp) {
        s.board[to]=null
        const player=s.players[p.owner==="White" ? "Black":"White"]
        player.momentum=Math.min(120,player.momentum+30)
      }
    }
  },
  Momentum:{
    support:true,
    valid:(v,to,p)=>friendly(v,p) && momentTargets(v,to).length>0 &&
      (p.blessing!=="Tactician" || v.players[v.active].deckCount>0),
    apply({s,p,to}) {
      p.statuses.push("Exhausted")
      if (p.blessing==="Tactician") {
        const count=Math.min(5,s.players[s.active].pile.length)
        s.pending={type:"PLAN",square:to,count,taken:0}
      } else if (p.kind==="Knight") p.statuses.push("Cleave")
      else s.pending={type:"MOMENT",square:to}
    }
  }
} satisfies Record<string,Rule>
