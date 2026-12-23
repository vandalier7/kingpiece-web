import {test} from "node:test"
import assert from "node:assert/strict"
import {createMatch,executeCommand,viewFor} from "../engine/match.ts"
import {sampleDeck} from "../engine/deck.ts"
import {destinations,stats} from "../engine/board.ts"
import {registry,cardTargets} from "../engine/cards/registry.ts"
import {selectable,spawnBase} from "../shared/game.ts"

const start=()=>createMatch({White:sampleDeck,Black:sampleDeck},()=>0)
const piece=(kind,owner="White",extra={})=>({kind,owner,hp:stats[kind].hp,statuses:[],...extra})
function run(s,cmd) {
  const before=structuredClone(s)
  const result=executeCommand(s,s.active,{...cmd,revision:s.revision})
  assert.deepEqual(s,before)
  assert.ok(result.ok,JSON.stringify(cmd)+" "+result.reason)
  assert.equal(result.state.revision,s.revision+1)
  return result.state
}
function play(s,card,to) {
  s.players[s.active].hand=[card]
  const v=viewFor(s,s.active)
  assert.ok(cardTargets(v,0).includes(to),card+" missing target "+to)
  assert.deepEqual(cardTargets(viewFor(s,s.active==="White"?"Black":"White"),0),[])
  const next=run(s,{type:"PLAY_CARD",index:0,to})
  assert.ok(!next.players[s.active].hand.includes(card))
  return next
}
const move=(s,from,to)=>run(s,{type:"MOVE",from,to})
const attack=(s,from,to)=>run(s,{type:"ATTACK",from,to})
test("registry covers the deck and Momentum",()=>{
  assert.deepEqual(Object.keys(registry).sort(),[...selectable,"Kingpiece","Momentum"].sort())
})
for(const [card,kind] of Object.entries(spawnBase)) test(card+" spawn, first blessing, Decree and Kingpiece",()=>{
  const s=start()
  s.board[11]=null
  const t=play(s,card,11)
  assert.equal(t.board[11].kind,kind)
  assert.equal(t.board[11].blessing,card)
  assert.ok(t.board[11].statuses.includes("Blessed"))
  assert.equal(t.board[11].hp,card==="Bastion"?120:stats[kind].hp)
  assert.equal(t.phase,"Decree")
  t.players.White.hand=[card]
  t.board[12]=null
  assert.deepEqual(cardTargets(viewFor(t,"White"),0),[])
  t.phase="Spawn"
  const u=play(t,card,12)
  assert.ok(!u.board[12].statuses.includes("Blessed"))
  assert.ok(play(u,"Kingpiece",12).board[12].statuses.includes("Blessed"))
})
test("illegal card requests do not consume the card or mutate the original",()=>{
  const s=start()
  s.players.White.hand=["Bastion"]
  const before=structuredClone(s)
  for(const [index,to] of [[0,11],[0,19],[0,8],[0,50],[1,11],[-1,11],[0.1,11]]) {
    assert.equal(executeCommand(s,"White",{type:"PLAY_CARD",index,to,revision:0}).ok,false)
  }
  assert.deepEqual(s,before)
})
test("Rook slides until blocked, Knight jumps exactly once",()=>{
  const s=start()
  s.board[17]=piece("Rook")
  s.board[21]=piece("Pawn","Black")
  assert.ok(destinations(s,"White",17).includes(21))
  assert.ok(!destinations(s,"White",17).includes(22))
  s.board[17]=piece("Knight")
  assert.ok(destinations(s,"White",17).includes(34))
  assert.ok(!destinations(s,"White",17).includes(37))
})
test("support limit, Wall decay, Demolition and Pillbox",()=>{
  let s=play(start(),"Emergency Cover",19)
  s=play(s,"Pillbox",9)
  assert.equal(s.board[9].hp,80)
  s.players.White.hand=["Demolition"]
  assert.deepEqual(cardTargets(viewFor(s,"White"),0),[])
  s=move(s,10,18)
  assert.equal(s.board[19].hp,40)
  s=play(s,"Demolition",19)
  assert.equal(s.board[19],null)
})
test("Pawn Labor requires movement, locks the new Official and preserves phase",()=>{
  let s=move(move(start(),10,18),50,42)
  s=play(s,"Pawn Labor",18)
  s=run(s,{type:"PROMOTE",kind:"Rook"})
  assert.equal(s.board[18].attack,12)
  assert.equal(s.board[18].hp,35)
  assert.deepEqual(destinations(s,"White",18),[])
  assert.equal(s.phase,"Spawn")
})
test("Guard, Mend and Endure last through the opposing attack",()=>{
  let s=start()
  s.board[17]=piece("Bishop","White",{hp:1})
  s.board[21]=piece("Rook","Black",{attack:33})
  s=play(play(play(s,"Mend",17),"Guard",17),"Endure",17)
  assert.equal(s.board[17].hp,16)
  s=attack(move(move(s,10,26),50,42),21,17)
  assert.equal(s.board[17].hp,1)
  assert.deepEqual(s.board[17].statuses,[])
})
test("Assault and Execution apply on attack",()=>{
  let s=start()
  s.board[17]=piece("Rook")
  s.board[21]=piece("Bishop","Black",{hp:32})
  s=play(play(s,"Assault",17),"Execution",17)
  s=attack(move(s,10,26),17,21)
  assert.equal(s.board[21],null)
})
test("Castle swaps, Hijack moves an enemy, Anathema moves without capture",()=>{
  const s=start()
  s.board[17]=piece("Rook")
  s.board[21]=piece("Bishop")
  const t=move(play(s,"Castle",17),17,21)
  assert.equal(t.board[17].kind,"Bishop")
  assert.equal(move(play(s,"Hijack",51),51,35).board[35].owner,"Black")
  const u=play(s,"Anathema",21)
  assert.deepEqual(destinations(u,"White",17),[])
  assert.equal(move(u,21,19).board[19].kind,"Bishop")
})
test("Ghost Knight moves on the outer ring and decays",()=>{
  const s=start()
  s.board[18]=piece("Knight")
  const t=move(play(s,"Ghost Knight",18),18,1)
  assert.equal(t.board[1].hp,60)
  assert.ok(destinations(move(t,51,43),"White",1).includes(18))
})
test("Warrant grants one turn of captures, Stronghold attacks within two tiles",()=>{
  const s=start()
  s.board[17]=piece("Rook")
  s.board[19]=piece("Knight","Black")
  const t=move(play(s,"Warrant",17),51,43)
  assert.ok(destinations(t,"White",17).includes(19))
  const u=attack(play(s,"Stronghold",17),17,19)
  assert.equal(u.board[17].hp,115)
  assert.equal(u.board[19].hp,49)
})
test("Momentum Cleave resolves exactly once on Attack entry",()=>{
  const s=start()
  s.board[17]=piece("Knight","White",{statuses:["Blessed"]})
  s.board[18]=piece("Knight","Black")
  const t=move(play(s,"Momentum",17),11,27)
  assert.equal(t.board[18].hp,41)
  assert.equal(t.players.White.momentum,12)
})
test("Momentum heal and lock require a second target",()=>{
  const s=start()
  s.board[17]=piece("Bishop","White",{statuses:["Blessed"],hp:35})
  const t=run(play(s,"Momentum",17),{type:"MOMENT",from:17,to:17})
  assert.equal(t.board[17].hp,55)
  s.board[17]=piece("Rook","White",{statuses:["Blessed"]})
  const u=run(play(s,"Momentum",17),{type:"MOMENT",from:17,to:51})
  assert.deepEqual(destinations(move(u,11,27),"Black",51),[])
})
test("Tactician choices are private and preserve selected order",()=>{
  let s=start()
  s.board[17]=piece("Bishop","White",{statuses:["Blessed"],blessing:"Tactician"})
  s=play(s,"Momentum",17)
  const order=[]
  while(s.pending) {
    assert.deepEqual(viewFor(s,"Black").options,[])
    order.push(viewFor(s,"White").options[1])
    s=run(s,{type:"PICK",index:1})
  }
  assert.deepEqual(s.players.White.pile.slice(-5).reverse(),order)
  s=move(move(s,11,27),51,43)
  assert.deepEqual(viewFor(s,"White").options,order.slice(0,2))
  assert.deepEqual(viewFor(s,"Black").options,[])
  assert.equal(run(s,{type:"PICK",index:1}).players.White.hand.at(-1),order[1])
})

test("local presets cover all selectable cards",async()=>{
  const {localDecks,validDeck}=await import("../engine/deck.ts")
  for (const deck of Object.values(localDecks)) assert.ok(validDeck(deck))
  assert.deepEqual(new Set(Object.values(localDecks).flat()),new Set(selectable))
})
test("Judgement hits the tile at the end of the opposing Decree, ignoring Guard",()=>{
  const s=start()
  s.board[19]=piece("Rook","Black")
  const t=run(play(s,"Judgement",19),{type:"END_DECREE"})
  assert.equal(t.board[19].hp,90)
  const u=run(play(t,"Guard",19),{type:"END_DECREE"})
  assert.equal(u.board[19].hp,70)
  assert.equal(u.judgements.length,0)
})
test("Nobody Move pins for one turn and still allows Attack",()=>{
  const s=play(start(),"Nobody Move",19)
  assert.deepEqual(destinations(s,"Black",51),[])
  const t=move(run(s,{type:"END_DECREE"}),11,27)
  assert.ok(destinations(t,"Black",51).includes(43))
})
test("double attack requires two different targets",()=>{
  const s=start()
  s.board[27]=piece("Knight","White",{statuses:["Blessed"],blessing:"Lancer"})
  s.board[37]=piece("Rook","Black")
  s.board[33]=piece("Bishop","Black")
  const ready=run(s,{type:"END_DECREE"})
  assert.equal(ready.phase,"Attack")
  assert.equal(ready.board[33].hp,75)
  const first=attack(ready,27,33)
  assert.equal(first.board[37].hp,90)
  assert.deepEqual(destinations(first,"White",27),[37])
  assert.equal(executeCommand(first,"White",{type:"ATTACK",revision:first.revision,from:27,to:33}).ok,false)
  const t=attack(first,27,37)
  assert.equal(t.board[37].hp,66)
  assert.equal(t.board[33].hp,51)
  assert.equal(t.active,"Black")
})
test("invalid attacks preserve the choice and a kill advances to the next attacker",()=>{
  const s=start()
  s.board[17]=piece("Rook")
  s.board[19]=piece("Rook","Black",{hp:10})
  s.board[27]=piece("Rook")
  s.board[35]=piece("Bishop","Black")
  const ready=run(s,{type:"END_DECREE"})
  const before=structuredClone(ready)
  for (const [from,to] of [[17,18],[17,35],[27,35]]) {
    assert.equal(executeCommand(ready,"White",{type:"ATTACK",revision:ready.revision,from,to}).ok,false)
  }
  assert.deepEqual(ready,before)
  const second=attack(ready,17,19)
  assert.deepEqual(destinations(second,"White",27),[35])
  const t=attack(second,27,35)
  assert.equal(t.board[19],null)
  assert.equal(t.board[35].hp,59)
  assert.equal(t.turn,2)
  assert.equal(t.players.Black.hand.length,5)
  assert.equal(executeCommand(t,"Black",{type:"ATTACK",revision:t.revision,from:35,to:27}).ok,false)
})
test("a blessed Cleric targets an ally and a Lancer cannot double-hit one target",()=>{
  const s=start()
  s.board[17]=piece("Bishop","White",{statuses:["Blessed"],blessing:"Cleric"})
  s.board[18]=piece("Knight","White",{hp:35,statuses:["Blessed"],blessing:"Lancer"})
  s.board[28]=piece("Rook","Black")
  const t=attack(attack(run(s,{type:"END_DECREE"}),17,18),18,28)
  assert.equal(t.active,"Black")
  assert.equal(t.board[18].hp,55)
  assert.equal(t.board[28].hp,66)
})
