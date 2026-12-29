# Pipeline City

Incremental game about building computing hardware. This glossary fixes the words the game and its audio share. Add a term only when a decision settles its meaning.

## Language

### Game

**Job key**:
The removable key that carries one client's job to the machine. The player plugs it in, and it holds the result when the job is done.
_Avoid_: key (alone), USB key

**Level**:
The player's progress step. Each level plays in its own level key.
_Avoid_: tier, rank

**Log note**:
A line the simulation writes to the game log when something happens. It has a kind and a text. Audio reads log notes to fire cues.
_Avoid_: event, message, note (alone)

**Level-up popup**:
The popup that opens when a level is reached. It holds the clock until the player closes it.
_Avoid_: celebration, level-up (alone)

**Part**:
One piece of hardware the player installs in a slot of the machine: a CPU, a stick of RAM, a card, a drive, a cooler, a fan.
_Avoid_: device, component

**Helper slot**:
The one slot beside the CPU on the first boards. It takes a cache module or a maths coprocessor, never both.
_Avoid_: coprocessor socket, cache slot

### Business

**Client type**:
A group of clients that send the same kind of work: Everyday, Calculation, Data, Web, Secure or Compute. A type covers one or more job classes.
_Avoid_: segment, customer type

**Campaign**:
What the player pays a minute to bring more requests of one client type, for a chosen time.
_Avoid_: ad, promotion (in player text)

**Share**:
The part of a client type's requests that comes to the player. The rivals have the rest.
_Avoid_: market share, weight

**Rival**:
An invented shop that serves the same clients. It answers in public when the player takes many of them.
_Avoid_: competitor, enemy

**Laptop**:
The panel with the Marketing, Market, Accounts and Servers screens. It is also the object on the desk that opens it.
_Avoid_: computer (alone), PC

**Traffic**:
The window that says which machine gets which clients: the router shares them all, the load balancer does, or the player splits the types by hand.
_Avoid_: port table (in player text)

**Load balancer**:
The app that gives each client to the machine that ends his job first. It runs on one of the machines.
_Avoid_: dispatcher, proxy

**Drain**:
The app that keeps new clients away from a machine while it ends its jobs, so that the player can change a part. In the game its button says "Take no clients".
_Avoid_: pause, lock

**Uplink**:
The cable from the switch of a rack to the router. All the traffic of its servers goes through it.
_Avoid_: trunk, backbone

**Controller**:
The small computer in a server that runs on standby power, reads its sensors and works its power button.
_Avoid_: BMC, remote card

### Interface

**Dock**:
The bottom-centre bar with the buttons Parts, Shop, Jobs, Machine, Almanac (keys 1 to 5) and, from level 4, Laptop (key 6).
_Avoid_: toolbar, inventory bar

**Panel slot**:
One of three places a panel opens: the right drawer (Machine), the bottom shelf (Parts) or the centre window (Shop, Jobs, Almanac, OS, Levels, Laptop). One centre window is open at a time.
_Avoid_: modal, sidebar

**Parts**:
The player-facing name of the spare parts the player owns, shown on the dock button and the shelf. Code and docs say inventory.
_Avoid_: inventory (in player text)

**View ladder**:
The bottom-left control that moves the camera between Room, Case, Board and Chip.
_Avoid_: zoom bar

**Overlay**:
A view layer on the board: Power, Airflow or Network. One is on at a time. Status (the tag over the PC and the list of the keys) is on by default and hides while one of the three is on.
_Avoid_: lens (in player text)

### Clock

**Pause**:
The player stopped the clock, with the HUD or Space. Only the player lifts it; the rail and a note under the bar show "Paused".
_Avoid_: stop, freeze

**Hold**:
A level-up popup, a tutorial popup or the in-game menu stops the clock. The player cannot lift it from the HUD. Closing the last holder resumes the clock, unless the player had paused first. The player reads "Paused" for a hold too, and the message says what lets the game go on.
_Avoid_: popup pause, menu pause

### Studio

**Studio**:
Build my PC or the Gallery. It opens from the main menu, runs its own machine and has no level.
_Avoid_: mode, sandbox

**Step**:
One change the player made in Build my PC that Undo reverses: a part fitted or removed, an OS, router or plan item set, or a swap.
_Avoid_: action, move, edit

**Swap**:
A step that replaces the whole machine in Build my PC: a preset, a saved build, reset or clear.
_Avoid_: load, replace

**In the way**:
Said of a part that must come out so the player can reach another part or slot. It goes back after the step.
_Avoid_: blocker, obstacle

### Audio

**Audio package**:
The audio designer's handoff: sound files, specs, mix tokens and the code plan. It is the source of truth for what plays and how loud.
_Avoid_: audio pack, sound bank

**Mix tokens**:
The audio package's data file with every level, fade, limit and rate number. Code reads these numbers and hard-codes none.
_Avoid_: audio config, mix settings

**Cue**:
One named sound the game plays for one purpose (`payout`, `ui_click`). A cue has one or more files.
_Avoid_: sound effect, clip, sfx

**Contact**:
A moment on the screen when something touches, lets go or turns (a plug is home, a part leaves its seat). The render code reports it; audio gives it a cue.
_Avoid_: hit, sound event

**Pitched cue**:
A cue whose pitch follows the level key. Its files exist in a few render roots.
_Avoid_: tonal cue

**Fixed cue**:
A cue that never changes pitch: every UI cue, pause, resume, speed changes, key eject.

**State rule**:
A rule that fires a cue from the change between two snapshots, not from a log note (link up, POST, pause).
_Avoid_: snapshot rule

**Level key**:
The musical key a level plays in. Level 1 is F Lydian; each next level goes up a fifth. Pitched cues, the level-up stinger and the music follow it.
_Avoid_: key (alone), tonality, tonic

**Render root**:
One of the four level keys (F, Gs, B, D) in which pitched cues are rendered. Other level keys are reached by moving the pitch at most one semitone.
_Avoid_: base key

**Level-up stinger**:
The cue that plays once per level reached, in the new level key. The music adds its own key-change chord on the same beat, six decibels lower.
_Avoid_: level-up sound, fanfare

**Afterglow**:
The game's reactive music, direction B. It changes with the machine and the game state.
_Avoid_: soundtrack, BGM

**Stem**:
One looping layer of Afterglow (bed, pluck, bass, shimmer, stress, pausebed), rendered once per level key.
_Avoid_: track, layer

**Music note**:
A short chromatic one-shot the music adds on top of a cue. It is quieter than the cue it follows.
_Avoid_: note (alone), accent

**Ambience**:
The two background loops: room and city, and machine hum. The hum follows the machine's fan speed.
_Avoid_: background noise, atmosphere

### Saves

**Previous save**:
A copy of the autosave, made before New game overwrites it. The main menu offers it as one row, only while it exists.
_Avoid_: backup slot, undo

### In-game UI

**Edge tab**:
An in-game panel that touches a screen edge, so the scene stays visible around it.
_Avoid_: glass panel (the older in-game look, see ADR 0001)
