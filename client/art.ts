/// <reference types="vite/client" />
import {isSpawnCard, spawnBase, type Blessing, type Card, type Piece, type Seat} from "../shared/game.ts"

const assets = import.meta.glob<string>("../images/*/*.png", {
  eager: true, import: "default", query: "?url"
})
function texture(path: string) {
  const url = assets["../images/" + path + ".png"]
  if (!url) throw new Error("Missing texture " + path)
  return url
}


export function pieceArt(kind:Piece["kind"], seat:Seat, blessing?:Blessing) {
  const image = (path:string, layer:string) =>
    `<img class="${layer}" draggable="false" src="${texture(path)}" alt="">`
  const base = kind === "Wall" || kind === "Stronghold" || kind === "Pillbox"
    ? `<img class="base" src="/${kind==="Wall" ? "cover" : kind.toLowerCase()}.png" alt="">` : image("piece/"+kind.toLowerCase(), "base")
  const mark = blessing ? image("blessedAdornment/"+blessing.toLowerCase(), "mark") : ""
  return `<span class="piece ${seat}">${base}${mark}</span>`
}

export function boardArt(piece: Piece) {
  const {kind,owner,blessing,statuses} = piece
  const official = kind === "Bishop" || kind === "Knight" || kind === "Rook"
  const mark = official && statuses.includes("Blessed") ? blessing ?? (kind === "Bishop" ? "Cleric" : kind === "Knight" ? "Lancer" : "Bastion") : undefined
  return pieceArt(kind,owner,mark)
}

type Category = "spawn" | "action" | "support" | "decree"
type Art = [Category, string, string]
const cards: Record<Card, Art> = {
  Cleric:["spawn","cleric","Moves diagonally. When blessed, can heal an adjacent Official."],
  Tactician:["spawn","tactician","Moves diagonally. When blessed, scry 2 at the start of your turn, plus 1 for each additional Tactician."],
  Lancer:["spawn","lancer","Jumps in an L shape. When blessed, can attack two targets per turn."],
  Bastion:["spawn","bastion","Moves along ranks and files. Blessing grants 30 extra maximum HP."],
  Judgement:["support","judgement","Mark a square. At the end of the opposing Decree, deal 20 true damage to its Official or obstacle."],
  "Nobody Move":["decree","nobodyMove","Pin enemy pieces for their next turn. Enter Attack."],
  Kingpiece:["action","kingpiece","Bless an Official on your home rank."],
  Anathema:["decree","anathema","Move a Bishop along a rank or file without capturing."],
  Castle:["decree","castle","Swap a Rook with a friendly Official on the same rank or file."],
  Warrant:["decree","warrant","End your turn. Next turn, an Official can capture an enemy Official at any HP."],
  Stronghold:["decree","stronghold","Turn a Rook into a Stronghold with 25 extra HP. Cannot replace your only blessed Official."],
  Hijack:["decree","hijack","Move an enemy piece as your own."],
  "Pawn Labor":["support","pawnLabor","Promote a pawn that has moved. It starts with 35 HP and 12 ATK."],
  Assault:["support","assault","Raise a friendly Official's attack by 50%."],
  Pillbox:["support","pillbox","Turn a friendly pawn into a Pillbox with 80 HP and 12 ATK."],
  Demolition:["support","demolition","Deal 50 damage to an obstacle."],
  Guard:["action","guard","Grant an Official 12 defense until your next turn."],
  Mend:["action","mend","Restore 15 HP to an Official."],
  Execution:["action","execution","Execute an enemy Official left below 12% HP by a normal attack."],
  "Emergency Cover":["action","emergencyCover","Place a wall on an empty square. It starts at 50 HP and loses 10 each turn."],
  Endure:["action","endure","An Official cannot fall below 1 HP until your next turn."],
  "Ghost Knight":["action","ghostKnight","A Knight can enter the outer ring, where it loses HP each turn and cannot be targeted."],
  Momentum:["support","moment","Use a Blessed Official's special ability."]
}

export function cardFace(card?:Card, seat:Seat="White") {
  if (!card) return `<img class="back" src="${texture("base/backCard")}" alt="">`
  const [type,key] = cards[card]
  let icon: string
  if (isSpawnCard(card)) icon = pieceArt(spawnBase[card], seat, card)
  else if ("../images/icon/"+key+".png" in assets)
    icon = `<img class="symbol" src="${texture("icon/"+key)}" alt="">`
  else
    // Four 4.3 cards have no separate symbol. Show only the center illustration.
    icon = `<span class="legacy"><img src="/cards/${key}.png" alt=""></span>`
  return `<span class="face ${type}${card.length > 9 ? " long" : ""}" style="background-image:url('${texture("base/"+type)}')">
    <span class="category">${type}</span>${icon}<b>${card}</b></span>`
}

export function cardDetails(card:Card) {
  return "<p>" + cards[card][2] + "</p>"
}
