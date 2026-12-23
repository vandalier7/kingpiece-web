import {isSpawnCard, officials, selectable, type Selection, type Card, type Official} from "../shared/game.ts"

export const sampleDeck: readonly Selection[] = [
  "Cleric","Tactician","Lancer","Lancer","Bastion","Bastion","Guard","Guard","Assault","Assault",
  "Endure","Endure","Mend","Mend","Castle","Castle","Execution","Execution"
]
export const localDecks = {
  starter:sampleDeck,
  tactics:[...sampleDeck.slice(0,6),"Anathema","Hijack","Warrant","Ghost Knight","Pawn Labor",
    "Judgement","Nobody Move","Castle","Assault","Guard","Endure","Execution"],
  siege:[...sampleDeck.slice(0,6),"Emergency Cover","Emergency Cover","Stronghold","Stronghold",
    "Pillbox","Pillbox","Demolition","Demolition","Mend","Guard","Warrant","Pawn Labor"]
} satisfies Record<string,readonly Selection[]>

export function isOfficial(name: unknown): name is Official {
  return officials.some(kind => kind === name)
}

export function validDeck(deck: unknown): deck is Selection[] {
  if (!Array.isArray(deck) || deck.length !== 18) return false
  const counts = new Map<string, number>()
  let spawns = 0
  for (const card of deck) {
    if (!selectable.includes(card)) return false
    const count = (counts.get(card) ?? 0) + 1
    if (count > (isSpawnCard(card) ? 3 : 2)) return false
    counts.set(card, count)
    if (isSpawnCard(card)) spawns++
  }
  return spawns >= 3 && spawns <= 6
}

// Supply entropy at setup only. The ordered piles are sufficient to resume play.
export type RandomIndex = (exclusiveLimit: number) => number
export function deal(deck: readonly Selection[], index: RandomIndex) {
  if (!validDeck(deck)) throw new Error("Invalid deck selection")
  function shuffle(cards: Card[]) {
    for (let i = cards.length - 1; i > 0; i--) {
      const j = index(i + 1)
      if (!Number.isInteger(j) || j < 0 || j > i) throw new RangeError("Invalid shuffle index")
      ;[cards[i], cards[j]] = [cards[j]!, cards[i]!]
    }
    return cards
  }
  const spawn = shuffle(deck.filter(isSpawnCard))
  const hand = shuffle([...spawn.splice(0, 3), "Kingpiece"])
  const pile = shuffle([...spawn, "Kingpiece", ...deck.filter(c => !isSpawnCard(c))])
  return {hand, pile, firstSpawn:true, supportUsed:false, momentum:0}
}
