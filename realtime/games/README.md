# Per-game server settings and rules

One file per game, listed in `index.js`. Every field is optional except `cap`.

| Field | Meaning | Default |
|---|---|---|
| `cap` | players in one copy of a room; more open `name~2` | 12 |
| `reserved` | names players may not take (lower case, no spaces) | none |
| `anyLetters` | names may use any alphabet, one per name (ignored with `CHAT=phrases`) | false |
| `namesPerRoom` | a name is unique within its room, not across the game (players cannot `move`) | false |
| `private` | invite-only rooms: nothing passes between players and `who` lists nobody | false |
| `tickMs` | how often changed player states are sent out (25 or more) | 110 |
| `stateBytes`, `dataBytes` | largest state and message body | 512 |
| `rates` | `{ all, state, input, msg, add }`, each `[per second, burst]` | see `lib/rooms.js` |
| `create(room)` | returns this room's rules, below | relay only |

## Rules

`create(room)` runs when a room opens and returns any of these. Keep the room's
own data (health, rounds, bombs) in the closure.

```js
create(room) {
  return {
    join(player) {},                   // player = { id, name, profile, state }
    leave(player) {},
    state(player, next) {},            // return false to drop it, or an object to use instead
    message(player, kind, data) {},    // return true when handled, so it is not relayed
    input(player, data) {},            // net.input(data) from a client; never relayed
    tick(ms) {},                       // every tickMs while the room has players
    close() {}                         // the last player left
  };
}
```

`room` gives the rules what they may do:

| | |
|---|---|
| `room.label`, `room.base` | the copy (`dust~2`) and the room asked for (`dust`) |
| `room.players()` | everyone in the room |
| `room.send(id, kind, data)` | a server message to one player |
| `room.broadcast(kind, data)` | a server message to everyone |
| `room.share(key, value)` | set a value all clients see in `shared` |
| `room.kick(id, message)` | remove one player and tell them why |
| `room.chat` | the server's chat setting, `'open'` or `'phrases'` |
| `room.now()` | server clock in ms |

Server messages reach the browser as `game` events `{kind, data}`, which no
player can fake; client input arrives with `net.input(data)`. A rule that throws is logged and skipped; it never takes the
server down. Test rules with `Rooms` directly, as `../test/rooms.test.js` does.
