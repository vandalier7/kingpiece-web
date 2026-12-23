import test from "node:test"
import assert from "node:assert/strict"
import {createMatch, viewFor, executeCommand} from "../engine/match.ts"
import {isSpawnCard, spawnBase} from "../shared/game.ts"
import {sampleDeck, validDeck} from "../engine/deck.ts"
import {destinations} from "../engine/board.ts"

function start() {
  let seed = 7
  return createMatch({White:sampleDeck,Black:sampleDeck}, n => (seed = seed * 48271 % 2147483647) % n)
}
const move = (from,to,revision=0) => ({type:"MOVE",from,to,revision})
const unit = (owner,kind="Pawn",hp=0) => ({owner,kind,hp,statuses:[]})
function accept(s,cmd) {
  const before = structuredClone(s)
  const r = executeCommand(s,s.active,cmd)
  assert.equal(r.ok,true,r.reason)
  assert.deepEqual(s,before)
  return r.state
}
test("reproducible deals, fixed Kingpieces, copy and spawn limits",()=>{
  const s = start()
  assert.deepEqual(s,start())
  assert.equal(s.board.length,64)
  assert.equal(s.board.filter(Boolean).length,12)
  for (const {hand,pile} of Object.values(s.players)) {
    assert.equal(hand.filter(isSpawnCard).length,3)
    assert.ok(hand.includes("Kingpiece"))
    assert.deepEqual([...hand,...pile].sort(),[...sampleDeck,"Kingpiece","Kingpiece"].sort())
  }
  for (const bad of ["Momentum","Kingpiece","unknown","Guard","Bishop","Knight","Rook"]) {
    assert.equal(validDeck(sampleDeck.with(0,bad)),false)
  }
  assert.equal(validDeck(sampleDeck.with(0,"Bastion")),true)
  assert.equal(validDeck(sampleDeck.with(0,"Bastion").with(1,"Bastion")),false)
  assert.equal(validDeck(sampleDeck.slice(1)),false)
  assert.equal(validDeck([...sampleDeck.slice(4),"Hijack","Hijack","Warrant","Warrant"]),false)
  assert.equal(validDeck([...sampleDeck.slice(3),"Hijack","Hijack","Warrant"]),true)
  assert.equal(validDeck(sampleDeck.with(6,"Lancer")),false)
})
test("spawn identities stay distinct from board pieces",()=>{
  assert.deepEqual(spawnBase,{Cleric:"Bishop", Tactician:"Bishop", Lancer:"Knight", Bastion:"Rook"})
  const {hand,pile}=start().players.White
  for (const name of Object.keys(spawnBase)) assert.ok([...hand,...pile].includes(name))
})
test("11 to 27, automatic Attack, private snapshots, replay protection",()=>{
  const s = start()
  const cmd = move(11,27)
  const r = executeCommand(s,"White",cmd)
  assert.deepEqual(r.events.map(e=>e.type),["MOVED","PHASE","TURN","PHASE","DRAW"])
  assert.equal(r.events[1].phase,"Attack")
  assert.equal(r.state.board[11],null)
  assert.deepEqual(r.state.board[27],{...s.board[11],moved:true})
  const w = viewFor(r.state,"White"), b = viewFor(r.state,"Black")
  assert.deepEqual(w.board,b.board)
  assert.equal(b.active,"Black")
  assert.equal(b.phase,"Spawn")
  assert.equal(b.revision,1)
  assert.deepEqual(b.players,{White:{handCount:4,deckCount:16,momentum:0},Black:{handCount:5,deckCount:15,momentum:0}})
  assert.equal(w.hand.length,4)
  assert.equal(b.hand.length,5)
  assert.deepEqual({...w,seat:null,hand:null},{...b,seat:null,hand:null})
  assert.ok(!JSON.stringify(r.events).includes("card"))
  w.hand.pop()
  w.board[27].owner="Black"
  assert.equal(r.state.players.White.hand.length,4)
  assert.equal(r.state.board[27].owner,"White")
  assert.equal(executeCommand(r.state,"White",cmd).reason,"STALE")
  assert.deepEqual(destinations(b,"Black",51),[43,35])
  assert.deepEqual(accept(r.state,move(51,35,1)),accept(JSON.parse(JSON.stringify(r.state)),move(51,35,1)))
})
test("illegal commands never mutate state",()=>{
  const s=start()
  s.board[19]=unit("Black")
  s.board[20]=unit("Black","Wall",30)
  const before=structuredClone(s)
  for(const cmd of [move(11,27),move(11,19),move(11,20),move(11,18),move(9,16),
    move(51,43),move(0,1),move(11,64),move(11.5,19),move(11,"19"),null,{type:"ATTACK",revision:0}])
    assert.equal(executeCommand(s,"White",cmd).ok,false)
  assert.equal(executeCommand(s,"Black",move(51,43)).reason,"WRONG_PLAYER")
  assert.deepEqual(s,before)
  s.phase="Attack"
  assert.equal(executeCommand(s,"White",move(10,18)).reason,"WRONG_PHASE")
})
test("Decree diagonal capture, momentum, support reset and empty deck",()=>{
  const s=start()
  s.phase="Decree"
  s.board[18]=unit("Black","Knight",65)
  s.players.White.supportUsed=true
  s.players.Black.pile=[]
  const t=accept(s,move(11,18))
  assert.equal(t.players.White.momentum,65)
  assert.equal(t.players.White.supportUsed,false)
  assert.equal(t.players.Black.hand.length,4)
})
test("promotion blocks movement and waits for the subsequent attack target",()=>{
  const s=start()
  s.board[42]=unit("White")
  s.board[52]=unit("Black","Bishop",75)
  const t=accept(s,move(42,51))
  assert.equal(t.pending.square,51)
  assert.equal(executeCommand(t,"White",move(10,18,1)).ok,false)
  assert.equal(executeCommand(t,"White",{type:"PROMOTE",kind:"Pawn",revision:1}).ok,false)
  const ready=accept(t,{type:"PROMOTE",kind:"Rook",revision:1})
  assert.equal(ready.phase,"Attack")
  assert.equal(ready.board[52].hp,75)
  const u=accept(ready,{type:"ATTACK",from:51,to:52,revision:2})
  assert.equal(u.phase,"Spawn")
  assert.equal(u.board[52].hp,59)
  assert.equal(u.active,"Black")
})
test("capturing the final blessed Official ends the match before promotion",()=>{
  const s=start()
  s.board[42]=unit("White")
  s.board[51]={...unit("Black","Rook",120),statuses:["Blessed"]}
  s.board[52]={...unit("Black","Bishop",75),blessing:"Cleric"}
  const t=accept(s,move(42,51))
  assert.equal(t.result,"White")
  assert.equal(t.pending,null)
  assert.equal(t.turn,1)
  assert.equal(executeCommand(t,"White",{type:"END_DECREE",revision:t.revision}).reason,"GAME_OVER")
})
test("another blessed Official on the Ghost ring prevents a loss",()=>{
  const s=start()
  s.board[18]={...unit("Black","Rook",90),statuses:["Blessed"]}
  s.board[1]={...unit("Black","Knight",65),statuses:["Blessed","Ghost","Decay"]}
  const t=accept(s,move(11,18))
  assert.equal(t.result,null)
  assert.equal(t.active,"Black")
})
test("a lethal first Lancer strike ends the match before a second strike",()=>{
  const s=start()
  s.board[27]={...unit("White","Knight",65),statuses:["Blessed"]}
  s.board[33]={...unit("Black","Bishop",20),statuses:["Blessed"]}
  s.board[37]=unit("Black","Rook",90)
  const ready=accept(s,{type:"END_DECREE",revision:0})
  const r=executeCommand(ready,"White",{type:"ATTACK",from:27,to:33,revision:1})
  assert.equal(r.ok,true)
  assert.equal(r.state.result,"White")
  assert.equal(r.state.pending,null)
  assert.deepEqual(r.events.at(-1),{type:"GAME_OVER",winner:"White"})
})
test("losing the final blessed Official to retaliation awards the opponent the win",()=>{
  const s=start()
  s.board[19]={...unit("White","Rook",10),statuses:["Blessed"]}
  s.board[27]=unit("Black")
  s.board[29]=unit("Black","Rook",90)
  const t=accept(s,move(19,27))
  assert.equal(t.result,"Black")
  assert.equal(t.turn,1)
})
test("retribution exhausts the capturer and credits damage",()=>{
  const s=start()
  s.board[19]=unit("White","Rook",90)
  s.board[27]=unit("Black")
  s.board[29]=unit("Black","Rook",90)
  const t=accept(s,move(19,27))
  assert.equal(t.board[27].hp,74)
  assert.equal(t.players.Black.momentum,16)
  assert.equal(t.players.White.momentum,10)
  assert.equal(t.active,"Black")
})

