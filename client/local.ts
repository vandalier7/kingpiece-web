import {createMatch, executeCommand, viewFor} from "../engine/match.ts"
import {localDecks} from "../engine/deck.ts"
import type {Command, Seat} from "../shared/game.ts"

function randomIndex(n: number) {
  const limit = 2 ** 32 - (2 ** 32 % n)
  let value: number
  do { value = crypto.getRandomValues(new Uint32Array(1))[0]! } while (value >= limit)
  return value % n
}

// Hot-seat only. A network adapter will bind the seat on the server.
export function localMatch(preset:keyof typeof localDecks="starter") {
  const sampleDeck=localDecks[preset]
  let state = createMatch({White:sampleDeck, Black:sampleDeck}, randomIndex)
  return {
    snapshot: () => viewFor(state, state.active),
    send(actor: Seat, cmd: Command) {
      const result = executeCommand(state, actor, cmd)
      if (!result.ok) return result
      state = result.state
      return {ok:true, events:result.events} as const
    }
  }
}
