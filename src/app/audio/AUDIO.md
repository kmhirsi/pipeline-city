# Audio

Sound for Pipeline City. Runs on the main thread. The worker stays audio-free (`src/architecture.test.ts`).

## Where things live

| What                                                            | Where                                                             |
| --------------------------------------------------------------- | ----------------------------------------------------------------- |
| Ogg files (SFX, UI, ambience, the band's notes)                 | `public/audio/{sfx,ui,ambience,music/band,music/notes}/`          |
| The score, the band's rules, where its notes stand in the files | `src/app/audio/band/`, `src/app/audio/tokens/band.ts` (generated) |
| Mix tokens: bus levels, ducking, fades, rate limits, cue table  | `src/app/audio/mixTokens.ts`, `tokens/` (generated)               |
| Specs, sources, previews, measurements                          | `docs/pipeline-city-audio/` (start at its `README.md`)            |

The game serves `public/audio/` at `audio/` (the `basePath` in the tokens). Load a file with `` `${import.meta.env.BASE_URL}audio/...` ``.

## Rules

- Do not edit `mixTokens.ts` or `tokens/*.ts` (its log rules and cue groups). Change `mix-tokens.json` in the docs package, or its generator (`sources/build_manifest.py`), then re-run the generator.
- Do not hard-code levels, timings or file lists. Read them from `MIX`.
- Check the package: `PYTHONUTF8=1 python3 docs/pipeline-city-audio/pipeline-city-audio/sources/check_refs.py` must print `OK`.

## Code

| File                                | Role                                                                                                                                                                                                                                    |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`                          | `initAudio()`, wired from `main.tsx`: unlock, load after `booted`, follow each snapshot; `?debug` adds the cue board                                                                                                                    |
| `engine.ts`                         | The real sink: AudioContext (opened on the first gesture), buses, ducking, one-file-at-a-time loader, `playCue`                                                                                                                         |
| `voices.ts`                         | Pure voice policy: rate limit, burst collapse, per-cue, per-bus and global caps, stealing                                                                                                                                               |
| `keys.ts`                           | Level to key, file and rate per cue (pure)                                                                                                                                                                                              |
| `contacts.ts`                       | What touches what on the screen, reported by the render code in its own words (no cue id). One listener: the director                                                                                                                   |
| `contactCues.ts`                    | A contact to its cue (pure): per kind of part, per kind of plug, per kind of case                                                                                                                                                       |
| `events.ts`                         | Log note to cue (`logRules`), and the new-notes tracker (no sound on a first snapshot)                                                                                                                                                  |
| `director.ts`                       | Snapshot to key change and cues. Driven through a `CueSink`, so tests use a fake                                                                                                                                                        |
| `cueBoard.ts`                       | `?debug` board: one button per cue, and the stress readout (each term)                                                                                                                                                                  |
| `stress.ts`                         | Stress amount (pure): worst throttle, VRM temperature and load ratio, power ratio; the largest term. Starts the music's overload; shown on the cue board                                                                                |
| `uiCues.ts`                         | UI sound mapping (pure): `data-cue` value and event to cue id                                                                                                                                                                           |
| `uiListener.ts`                     | The one document-level UI listener (click, checkbox change, arrows, Esc). Installed by `initAudio`                                                                                                                                      |
| `volume.ts`                         | The player's mix rules (pure): slider gain, snap, `busGains` (bus dB times slider gain), per-device read and write                                                                                                                      |
| `mix.ts`                            | The live mix: signal `audioMix`, `setSlider`, `setMuted` (wraps `volume.ts` with localStorage)                                                                                                                                          |
| `ambience.ts`                       | Ambience controller (pure): room loop on/off, hum on while powered, hum level and rate from fan speed, pause dip. Driven by the director through an `AmbienceSink` (`startLoop`, `stopLoop`, `setLoop`, `dipLoop`), so tests use a fake |
| `rackAmbience.ts`                   | The hum of the racks and the air conditioner (pure), and when a battery supply beeps (`batteryBeep.ts`)                                                                                                                                 |
| `rackCues.ts`                       | The contacts of a server and of the half rack to their cues (pure)                                                                                                                                                                      |
| `ears.ts`                           | How far the eye is from the racks and the air conditioner, reported by the room                                                                                                                                                         |
| `music.ts`                          | What the game asks of the band (pure): one wish, the mood and the key. Driven by the director through a `MusicSink`, so tests use a fake                                                                                                |
| `band/pieces.ts`, `band/score.ts`   | The score: five pieces, and the notes of one bar for each player (pure)                                                                                                                                                                 |
| `band/plan.ts`, `band/conductor.ts` | Which bar plays when, and what a change of the game changes (pure: the caller gives the clock)                                                                                                                                          |
| `band/player.ts`, `engineBand.ts`   | The notes on the audio clock: a source and a gain each, one room, one echo; the timer of the conductor                                                                                                                                  |
| `musicNotes.ts`                     | Music notes (pure): the event to note map (`noteSpecFor`), the scale math (`noteMidi`), the note id, and the 8-voice cap (`createNoteVoices`). Driven by the director through a `MusicNoteSink`                                         |

### Settings mix

- The Sound block sits in the Settings modal (`src/core/ui/panels/MainMenu.tsx`, `SoundRows`).
- Gain is `(v / 100)^2` on top of each bus default. Each slider drives its buses only. Mute sets every bus to 0.
- `index.ts` follows `audioMix` and calls `engine.applyMix`. A live change ramps (20 ms); a new graph sets it at once.
- Stored per device in localStorage (`MIX.sliders.storageKey`), wrapped in try/catch. Not in the save.
- Each slider plays `ui_value_change` on its arrow keys and on release (its click), at the new level.

Loading decodes with an `OfflineAudioContext`, so it needs no gesture. A cue whose file is not decoded is skipped, and its file loads for next time. Boot order: the band's notes (the piano first), the loops, the UI, the first file of every other cue, then the further takes. One file loads at a time.

### Log note cues (ticket #53)

- `logRules` (first match wins) live in `docs/pipeline-city-audio/pipeline-city-audio/sources/build_manifest.py`. The `level` rule has no cue: level-up waits for its own ticket.
- `director.ts`: when `pendingSwaps` shrinks in a snapshot, the first `install` cue of that snapshot plays `swap_done` instead. The other `install` cues of that snapshot play nothing.
- `install` and `uninstall` are the hand that takes the part: soft, at the start. The seat, the screws and the plugs come later, as contacts (see "Contacts"). A cable note and `key N plugged in` play nothing: their contacts do. An OS and a formatted drive touch nothing, so they keep a tone (`os_install`, `os_remove`).
- Notes of one snapshot play in log order, 40 ms apart. The tracker resets on load, new game, leaving a game and a tick that moves back (ADR-0002).
- Every `note(kind, text)` call site in `src/features` and `src/worker` maps to a cue through these rules. Call sites with another signature are not audio: `npu/sim/port.ts` (`note(core, step, ...)`), `tpm/sim/tpm.ts` (`note(ticks, cmd)`), `cpu/sim/engines/root.ts` (`note({ kind, a, b, c })`), and the UI helpers `board/ui/builddrag.ts` and `board/render/three/buildmode3d.ts`. The note `download #NN failed` (`network/sim/network.ts`) plays nothing. A null cue in the rules is a choice: the notes of the network, the sandbox, a warm wire, a battery supply and the last goal are silent, because the screen shows them.

### Contacts: the sounds of building

- The log says that a part is in when the sim put it in. On the screen it lands 0.7 to 2 s later. So the render code reports each touch at the frame where it shows: `contact({ what, ... })`. `contactCues.ts` gives its cue and `director.onContact` plays it, in the scenes `game` and `build` only.
- Who reports: `partmotion.ts` (`touchesIn` in `buildmotion.ts`: latches or screws undone, off, seat, screws or lever, latches home), `plugframe.ts` and `plugreel.ts` (plug home, out, fallen, cable run), `machine/door.ts` (`doorTouches`), `casedetail/powerbutton.ts`, `room3d/{keyhand,keys,flight}.ts` (keys and letters).
- The game and Build my PC run the same code, so a part sounds the same in both. The stage plays no cue for a plug.
- The rack: `three/rack/touches.ts` reports a server's steps (`what: 'server'`) from the pose itself, so whoever moves a server through `Rack.pose` is heard. `world/rackroll.ts` reports the half rack on its castors (`what: 'rack'`). `rackCues.ts` gives their cues.
- A new kind of part needs a row in `PARTS` (`contactCues.test.ts` fails without it). A new contact names what happens, never a sound.
- These cues are recordings (CC0): three takes or more, played in turn. `docs/pipeline-city-audio/pipeline-city-audio/LICENSES.md` names each source. To cut one again: `sources/organic_cuts.py`, then `gen_organic.py <folder of clips> <cue>`, `build_manifest.py`, Prettier, `check_refs.py`.

### State rules and the clock (ticket #54)

- `director.ts` `onSnapshot` plays the state rules of SPEC §3.2 from the diff with the last snapshot: link up, saturated, link down, POST, booted, error, PSU trip, key out.
- Boot: `post_boot` on `posting`. `boot_ready` on `idle-os`, or on the first `running` after POST (the no-OS flow). The director keeps a `posted` flag per boot, so a later job's `loading` -> `running` plays nothing.
- A rule is skipped when a note of its family played a cue in the same snapshot: error and PSU trip skip on a `fault` note, key out on a `key` note.
- A breaker that opens plays `breaker_trip`, one that closes `breaker_set` (`breakerCues` in `stateRules.ts`), also when the player does it. A battery supply that runs on its cells beeps (`batteryBeep.ts`): four times at first, then each minute, and more often when it is nearly empty (`MIX.batteryBeep`), by the real clock.
- No state rule plays on the first snapshot, after a reset, or on the snapshot where a loaded save's tick goes back.
- `onUi(UiInput)` plays `ui_error` on a sim crash. Pause, resume and a speed change have no cue: the music and the hum follow the clock.
- Holds: `levelUp`, `tutorial` (popup) and `menu`. Opening the menu plays `ui_panel_open`. `index.ts` derives the hold from the signals.
- The clock never suspends the AudioContext. Cues play while the clock is stopped. Only a hidden tab suspends it (ticket #59).

### Hidden tab (ticket #59)

- `index.ts` listens to `visibilitychange` and calls `engine.setHidden(hidden)`. Nothing else calls it: Pause and Hold never suspend.
- Hidden: queued cues (voices not yet started) stop, new cues are refused, and the master fades out over `hiddenTab.fadeOutMs` (500 ms). The context suspends `hiddenTab.suspendAfterMs` (2000 ms) after hiding. A tab that returns first cancels the suspend.
- Visible: the context resumes and the master fades in over `hiddenTab.fadeInMs` (800 ms).
- The fade is its own node between master and the output, so the Settings mix does not fight it.
- The game clock and the sim are not touched. The tokens are in `mix-tokens.json` (`hiddenTab`).

### Level-up stinger and key change (ticket #55)

- A `level` log note, or the level-up popup opening, plays `level_up` of the NEW key once. Several levels in one tick give one stinger. The popup and the note of one level play it once between them.
- Timing: `level_up` has `quantise: 'beat'`: it starts on the music's next beat (`secondsToBeat`, `engineBand.ts`). This replaces the SPEC's next-bar rule (owner choice). Token: `levelUp.quantise` in `mix-tokens.json` (generator `build_manifest.py`). With no music it plays at once.
- Sandbox games, load, new game and any level change with no note move the key and play no stinger.
- Files: a level change loads the new key's stinger (`setKeyPc` -> `preloadKey`) and the next level's stinger, so the level-up after this one finds it decoded. The first snapshot of a game sets the level 1 key, which loads the level 2 stinger. A jump of several levels in one tick can skip the stinger of the level it lands on (its file loads at that change). A cue whose file is not decoded when it plays is skipped, never delayed. The stinger ducks other sound by the `milestone` depth.
- The popup can open before the snapshot of its level. The stinger then sets its own level's key first (`director.ts`, `stinger`), so its file is the new key's.

### Ambience: room and hum (ticket #58)

- `director.ts` owns `createAmbience` (`ambience.ts`). It takes each snapshot (`powered`, `devices`), each clock input (`speed`), the scene (`onScene`, from `main.tsx`: `menu` and `game` are the room scene; `build` and `gallery` are the studios) and the first gesture (`onUnlock`, from `unlockOnGesture`). A sink without the ambience calls (a cue-only test) gets none.
- Room loop `amb_room_city_loop`: on while the room scene shows and after the first gesture. Fades in 2000 ms (`startLoop`), out 1500 ms (`stopLoop`). Clock stops do not change it.
- Hum `amb_machine_hum_loop`: on while `snapshot.powered`. Fades in 1200 ms, out 900 ms.
- Hum level: `humGainDb(x)` (-6 dB at x = 0, 0 dB at 1) and rate `humRate(x)` (0.92 to 1.12), sent by `setLoop` and ramped over `fanFollow.smoothMs` (800 ms). `x` is `fanSpeed`: the mean `DeviceSnap.fan` of the devices that have a fan (kind `gpu` or `npu`, or any device whose fan turns), or 0.5 when none does.
- Clock stopped (speed 0: Pause or Hold): `dipLoop` dips the hum by `pause.ambienceGainDb` (-4 dB) over `pause.fadeMs`. The room does not dip.
- Racks (`rackAmbience.ts`): `amb_rack_hum_loop` plays while a server runs. Its level grows with the number of servers and the mean speed of their fans, its rate with the speed alone. `amb_aircon_loop` plays while the air conditioner has power, by the heat it moves. Both get quieter with the distance from the eye (`ears.ts`; `world/rackears.ts` measures it in metres each beat). With a server in view the PC's hum is silent. A game without a rack plays and loads none of it.
- Engine: each loop is level, then pause dip, then the ambience duck. A start or fade gets its own fade node, so a fade-out and a new start can overlap. A loop wished before the AudioContext opens starts at the gesture. A loop not yet decoded starts when it loads.
- Loop ends: `loopStart = 0`, `loopEnd = MIX.ambience[id].samples / sampleRate`. The counts come from the manifest (`build_manifest.py` writes `samples` into the ambience tokens). A decoded length that differs logs one warning per file.

### UI sounds (ticket #56)

- A DOM attribute names the cue. `data-cue="<cue id>"` plays that cue on click (a native button or link by its own click; Enter and Space on a non-native element, such as a `role="radio"` div, by the key listener).
- `data-cue="ui_toggle"` (a checkbox) plays `ui_toggle_on` or `ui_toggle_off` on its change event.
- `data-cue="ui_tab_switch"` on a tab plays on click.
- `data-cue="ui_value_change"` on a range input plays on click and on the Left and Right arrow keys. Value branches (New game choices) use it too.
- `data-cue="silent"` plays no click sound. Use it on the clock buttons, on a slider, and where the menu already plays the cue.
- A label that wraps a hidden file input carries `data-cue="ui_click"`; the input gets `data-cue="silent"`. The click the label forwards to the input then plays nothing, so one activation plays one click.
- Hover, keyboard focus and a screen change are silent: only what the player does plays. Esc: `ui_back` while a `[role=dialog]`, `[role=alertdialog]` or `[role=menu]` is open. Arrows: `ui_value_change` on an element with `data-cue="ui_value_change"`, for Left and Right (Up and Down play nothing).
- Nothing plays before the unlock gesture (`playCue` is silent until the context runs).
- Covered: the main menu (buttons, Settings sliders, Graphics entry), New game, the in-game menu (items, UI size slider), the HUD chips, speed rail, level bar, power bill, stats dock, the HUD InventoryBar (8 buttons), the sandbox HUD (SANDBOX and LEVEL chips), the tutorial card buttons, the Controls Done and Confirm buttons (Back), the OS window (tabs, close) and the Graphics sheet (tab bar, slider). Not yet: other panels (Log, Shop, Build my PC, OS pages, Trace), the rest of the Graphics sheet.

### UI sounds: toasts, panels, drag, typing, sliders (ticket #57)

- A hint toast plays `ui_warn` when it shows only if it warns of a true risk (`risk` in `logicHints.ts`): overheating, a burnt part, a tripped or overloaded supply, a full line of jobs, a network that is down, a trouble of a machine out of view, and the room's power and heat (not a warm wire). The other hints are silent. The refused-action notice plays `ui_error`.
- Panels: each panel root carries `data-cue="ui_panel_open"` as a marker. `panelCues.ts` plays `ui_panel_open` when the inventory, Shop, Almanac, Log, OS or Build flag turns on. The director plays it when the in-game menu holds the clock. The marker itself plays nothing on click. Each close button carries `data-cue="ui_panel_close"`.
- Part drag: `drag3d.ts` plays `ui_pickup` when a part drag starts (from the shelf or from the board).
- The tutorial typing is silent.
- Sliders are silent (`data-cue="silent"`). A volume slider plays `ui_value_change` once per 5 % step (`slideTo` in `settingsParts.tsx`), so the player hears the new level.
- The Build flyout (`BuildMode.tsx`): `panelCues.ts` plays `ui_panel_open` when `buildOpen` turns on (the Build my PC button plays `ui_click` only). Its X carries `ui_panel_close`. The machine list (`BuildMachine.tsx`) carries the open marker and has no close button of its own.

### Music: the Night shift band

The owner chose this direction (sketch B): electric piano, round bass, brushes and a soft lead, a slow swing at 78 beats a minute. The game plays the score note by note, so the music follows the game on the beat, in every key, and has no loop and no seam.

- Score (`band/pieces.ts`): five pieces of 32 bars (98 s each), written as text. They play in order. Each round gives the tune to the next instrument (pluck, vibraphone, hard piano), so eight minutes pass before a piece comes again, and 25 before it comes with the same lead. To add a piece, add its data: `score.test.ts` checks the bars, the chords and the scale. Every note is in the level's scale, so the cues fit on each bar.
- Moods (`MOODS` in `band/plan.ts`; the phase gives the mood in `music.ts`):

| Mood     | When                                          | Players                                     | LUFS |
| -------- | --------------------------------------------- | ------------------------------------------- | ---- |
| menu     | main menu, Build my PC, Gallery (always in F) | piano, tune                                 | -23  |
| off      | the PC is off or boots                        | piano, one chord a bar                      | -26  |
| idle     | the PC waits                                  | piano, bass on 1 and 3                      | -25  |
| working  | the PC works                                  | piano, bass, brushes, tune                  | -23  |
| overload | works at a stress of 0.3 (until under 0.1)    | piano, one held bass note, brushes; no tune | -24  |
| trouble  | the error phase                               | piano, one chord a bar, one held bass note  | -27  |
| paused   | Pause or a Hold, in any phase                 | piano, one chord a bar, darker (900 Hz)     | -28  |

- The levels are targets of the music alone at the default sliders. `MIX.music.moodDb` sets them. `node tools/music-render.mjs [--out <folder>]` plays each mood offline through the real conductor and players and prints its loudness: run it after a change of the score or the desk (`MIX.music.band`).
- Time: players leave on the next beat and enter on the next bar. A state must hold for a bar first; a pause and a new screen are followed at once. A new key starts on the next beat with a new chord. The conductor plans one bar ahead (`engineBand.ts` looks four times a second) and takes the planned notes back when the game changes.
- A hard failure (`hardFault` in `stateRules.ts`): the band stops at once, the stinger plays, and only the room is heard for four seconds. Then the band comes back on a bar line.
- Rest: after a piece the room is alone for 30 to 60 s, but never in the first five minutes. A new screen ends the rest.
- Hidden tab: the context suspends, and the band's clock with it. It goes on where it was.
- With Music, Master or Mute at zero the band plans no note, so it costs nothing.
- Notes: one file per instrument (`public/audio/music/band/`, 0.34 MB in all, 24 MB decoded), a note every four semitones, so a note moves two semitones at most. `sources/music/gen_band.py` in the docs package makes them by synthesis and writes `tokens/band.ts`. No recording is used.
- `playCue(..., { perBeat })`: at most four note cues start in one beat; the rest of a crowd merge.
- Stress (`stress.ts`): each term is 0 at its threshold and reaches 1 at `STRESS_SCALE` (0.2) past it. Throttle: 1 minus the worst device throttle. Temperature: VRM temperature between throttle and damage temperature. VRM: load ratio minus 1. Power: totalW / budgetW minus 0.9. The amount is the largest term.

### Music notes (ticket #65)

- Each mapped log note plays its music note on the music bus, in addition to its cue. The note is quieter than its cue (`MIX.music.cueGainDb`), and it has its own echo send (`NOTE_ECHO`, a 0.75-beat delay at -12 dB, feedback 0.3). The matching cue ducks the music bus by its duck class.
- Key: the note follows the level key (F at level 1, C at level 2). `noteMidi` keeps a degree inside its register (`REGISTER`, inclusive bounds). A note is never rate-shifted.
- Cap: 8 note voices at once (`NOTE_VOICE_MAX`). A ninth steals the oldest. A voice ends after its length (`NOTE_DUR_S`), so an ended voice is not stolen.
- Files: `public/audio/music/notes/<id>.ogg`, id `music_note_<family>_<token>` (for example `music_note_glint_F5`). The engine decodes all 75 note files at boot (`startLoading`, as fixed files), so each note plays on its first hit. A note whose file failed to load is skipped.
- Not built: cents detune (it would rate-shift the file), the 1/12-beat quantise snap, per-kind rate limits, and the reverb send (the graph has no reverb node).

### Level-up chord (ticket #64)

- The level-up chord `music_levelup_<KEY>` plays with the SFX stinger on the same beat, at `MIX.music.levelupWithSfxDb` (-6 dB). It is the first step's key; several levels in one tick give one chord. `setKeyPc` loads the chord of the next key.

### Studios: Build my PC and Gallery (ticket #66)

- Both studios keep the menu's music and have no room loop. The room loop plays only on menu and game (`director.onScene`).
- The studios play in F (level 1) whatever save is loaded. Entering a studio sets the key and the music follows with a crossfade. Leaving it gives back the game's key (kept from the last snapshot).
- The hum follows the studio machine while Build my PC shows it: `studio.ts` (`studioMachine` signal) is written by `BuildStage.syncRun` each tick and cleared on dispose. `director.onStudio` passes it to `ambience.onStudio`, which overrides the game's machine. Gallery passes an off machine, so no hum there.
- Build my PC cues (`buildmode3d.ts`, `BuildBars.tsx`, `builddrag.ts`): power on/off on a power change; `install` and `uninstall` on each fit or removal step and on a new case or board, then the contacts of the parts and plugs as they move (see "Contacts"); `os_install`/`os_remove` for an OS or an internet plan, `part_set`/`part_lift` for a router; the run-speed buttons are silent; `ui_confirm` when a benchmark starts and `job_fulfilled` when it finishes (not when stopped); `ui_pickup` when a drag starts (past the slop); `ui_error` on a refusal, as in the game.
- The tags of both studios (`PartShelf` rail, `data-cue="ui_tab_switch"`) play the tab cue. The Build flyout's open cue is the panel watcher's (`panelCues.ts`).
- Gallery: `ui_tab_switch` on a category change (keys and the rail's own tags), `ui_value_change` on a part change (keys, the foot's steppers, a tile). The turntable's drag and zoom stay silent.
- Open: the SPEC's "Done: N steps" confirm (SPEC line 199) is not built. The SPEC's save-level rule (line 302) is not followed: studios always use F.

### Browser check (ticket #67)

- `node tools/audio-check.mjs [--no-build] [--png out.png]` runs the compiled game (`vite build`, then `vite preview` on `PORT`, default 5198) in headless Chrome on the real GPU.
- It checks: each ambience decode equals its manifest `samples`; the band's files are decoded at the menu; no AudioContext or source start before a click; the context runs after it; a burst of install and plug cue calls (cue board, `?debug`) keeps the voices at 24 or fewer and the master peak under 1.0; no console or page error.
- The voice count is `window.__audioProbe.voices` (engine.ts). It is filled only when the page sets `window.__audioProbe` first, so a normal game sets nothing.
- Offline, not in the browser check: `node tools/loop-seams.mjs` decodes each ambience loop in Chrome and checks the seam step against the typical step (factor 4). It checks the asset, not the playback. Nothing here shows that no click is heard.

## Status

Tracer bullet (ticket #51): log notes play their cues. Ticket #53: every log note has its cue, and the swap-done rule. Ticket #54: state rules, clock and holds. Ticket #55: level-up stinger and the beat hook. Ticket #56: UI sounds on the menus and HUD (see "UI sounds"). Ticket #58: room loop and machine hum. Ticket #61: menu and game music; the Night shift band took the place of its loops (see "Music"). Ticket #65: music notes on game events. Ticket #66: studios (Build my PC and Gallery) with their own hum, key and cues (see "Studios"). Not yet built: UI sounds on the remaining panels. The plan is in the package's `IMPLEMENTATION.md`.
