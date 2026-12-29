# Licences

Three kinds of audio are in this package. All of it may be used, changed and shipped without attribution; no file comes from a "royalty-free" library, a preset or an AI audio generator.

| Part | Files | Scripts | Origin |
|---|---:|---|---|
| The hands: parts, latches, screws, plugs, the side panel, keys, letters, power, fans (`sfx/<cue>__<number>.ogg`, `ui/ui_pickup__<number>.ogg`) | 201 | `sources/gen_organic.py`, `organic_cuts.py` | recordings, CC0-1.0 (list below) |
| Ambience: the room, the machine's fans, the servers' fans, the air conditioner | 4 | `sources/gen_organic.py` | recordings, CC0-1.0 (list below) |
| SFX: jobs, money, network, faults, OS, speed, the battery supply's beep | 132 | `sources/sfxlib.py`, `sources/gen_sfx.py` | original synthesis, 2026-11-21 |
| UI | 25 | `sources/gen_ui.py` | original synthesis, 2026-11-21 |
| Music | 106 | `sources/music/*.py` | original synthesis, 2026-11-21 (event notes) and 2026-12-29 (the band); `sources/music/LICENSES.md` |

The synthesis (numpy/scipy oscillators, noise, filters and envelopes) was made for Pipeline City. Tools, none of which ships with the game: Python 3, numpy (BSD), scipy (BSD), matplotlib (PSF-style), soundfile/libsndfile (BSD/LGPL), ffmpeg/libvorbis (LGPL/BSD).

## Recordings

- Licence of each clip: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (public domain dedication). Taken on 2026-12-27.
- **How the licence was read:** from the licence field of the public dataset copy that each clip was taken from ([benjamin-paine/freesound-laion-640k](https://huggingface.co/datasets/benjamin-paine/freesound-laion-640k)), not from the clip's own page: Freesound does not allow automated reading. The owner confirmed the licences of the clips below on 2026-12-27, before the first push. A new clip needs the same check: a person opens its page and sees "Creative Commons 0".
- What was done to each clip: a short window cut out, made mono, its steady noise taken down, filtered, faded, some layered or played at another rate, set to its level token, and encoded as Ogg Vorbis. The exact seconds and options of each take: `sources/organic_cuts.py`; per file: `sources/manifest_organic.json` (`source`).

| Clip (its page) | Title | Author | Used in |
|---|---|---|---|
| [52050](https://freesound.org/people/guitarguy1985/sounds/52050/) | computerstartup | guitarguy1985 | `power_on__1`, `power_on__2` |
| [56243](https://freesound.org/people/Q.K./sounds/56243/) | Latch 01 | Q.K. | `latch_open__4` |
| [56244](https://freesound.org/people/Q.K./sounds/56244/) | Latch 02 | Q.K. | `card_in__3`, `lever_shut__3` |
| [56246](https://freesound.org/people/Q.K./sounds/56246/) | Latch 04 | Q.K. | `lever_open__3` |
| [59810](https://freesound.org/people/Runey/sounds/59810/) | elevator lit | Runey | `panel_open__1`, `panel_shut__1`, `panel_shut__2`, `panel_shut__3` |
| [118264](https://freesound.org/people/pwausc1/sounds/118264/) | Power Supply | pwausc1 | `plug_lan_in__1`, `plug_lan_in__2`, `plug_lan_in__3`, `plug_lan_out__2`, `plug_lan_out__3` |
| [118610](https://freesound.org/people/krb21/sounds/118610/) | opening and closing latches | krb21 | `latch_shut__3`, `lever_open__1`, `lever_open__2`, `lever_shut__1`, `lever_shut__2` |
| [123011](https://freesound.org/people/j1987/sounds/123011/) | pickupplasticobject | j1987 | `part_set__1`, `part_set__2`, `part_lift__1`, `part_lift__2`, `part_lift__3`, `board_set__2`, `plug_drop__3` |
| [123625](https://freesound.org/people/LampEight/sounds/123625/) | Desktop hits | LampEight | `metal_set__1`, `metal_set__2`, `metal_set__3`, `metal_lift__1`, `metal_lift__2`, `metal_lift__3`, `board_set__1`, `board_set__2`, `board_set__3`, `panel_shut__1`, `panel_shut__2`, `panel_shut__3` |
| [123627](https://freesound.org/people/LampEight/sounds/123627/) | Desktop lifts + slam 2 | LampEight | `case_set__1`, `case_set__2`, `case_set__3`, `panel_open__2`, `panel_open__3` |
| [155540](https://freesound.org/people/BigKahuna360/sounds/155540/) | Handling USB Key | BigKahuna360 | `install__1`, `install__2`, `install__3`, `uninstall__1`, `uninstall__2`, `ui_pickup__1`, `ui_pickup__2`, `ui_pickup__3` |
| [155544](https://freesound.org/people/BigKahuna360/sounds/155544/) | USB Slide Out 2 | BigKahuna360 | `plug_small_out__1`, `plug_lan_in__2` |
| [155545](https://freesound.org/people/BigKahuna360/sounds/155545/) | USB Slide Out | BigKahuna360 | `plug_small_in__4`, `key_eject__3` |
| [159342](https://freesound.org/people/Huminaatio/sounds/159342/) | Putting & pulling cartridges from Famicom | Huminaatio | `slot_in__1`, `slot_in__2`, `slot_in__3`, `slot_out__1`, `slot_out__2`, `slot_out__3`, `card_in__2`, `board_set__1`, `board_set__3`, `plug_small_out__3` |
| [184309](https://freesound.org/people/swiftoid/sounds/184309/) | Vacuum Chord Being Wound in | swiftoid | `cable_run__2`, `cable_run__3` |
| [184312](https://freesound.org/people/swiftoid/sounds/184312/) | Vacuum Chord Being Pulled Out 02 - Floppy | swiftoid | `cable_run__1` |
| [191580](https://freesound.org/people/TimBahrij/sounds/191580/) | electric desk fan start up, run and stop | TimBahrij | `power_on__2`, `power_off__1`, `power_off__2` |
| [211994](https://freesound.org/people/qubodup/sounds/211994/) | Computer Hum Noise | qubodup | `amb_machine_hum_loop` |
| [265020](https://freesound.org/people/sethlind/sounds/265020/) | Paper handling | sethlind | `install__4`, `uninstall__3`, `letter_open__1`, `letter_open__2`, `letter_open__3`, `letter_shut__1`, `letter_shut__2`, `letter_shut__3` |
| [322320](https://freesound.org/people/XenosNS/sounds/322320/) | insertcartridge | XenosNS | `card_in__1`, `card_in__3` |
| [353245](https://freesound.org/people/nettimato/sounds/353245/) | screwing and unscrewing brass | nettimato | `screw_in__1`, `screw_in__2`, `screw_in__3`, `screw_out__1`, `screw_out__2`, `screw_out__3` |
| [419978](https://freesound.org/people/14FPanskaVesecka_Karolina/sounds/419978/) | Pluging-off power supply from the electircity | 14FPanskaVesecka_Karolina | `plug_mains_out__2` |
| [426762](https://freesound.org/people/KieranKeegan/sounds/426762/) | Small plastic click | KieranKeegan | `plug_lan_out__1`, `plug_lan_out__2` |
| [434001](https://freesound.org/people/Snake16547/sounds/434001/) | Power plugging | Snake16547 | `plug_mains_in__3`, `plug_mains_in__4`, `plug_mains_out__3` |
| [434005](https://freesound.org/people/Snake16547/sounds/434005/) | USB Port plugging | Snake16547 | `cpu_set__1`, `cpu_set__2`, `cpu_set__3`, `plug_video_in__1`, `plug_video_in__2`, `plug_video_in__3`, `plug_video_out__1`, `plug_video_out__2`, `plug_video_out__3`, `plug_drop__1`, `plug_drop__2`, `key_plug__3`, `key_plug__4`, `key_eject__2` |
| [459243](https://freesound.org/people/Keegan_Miner/sounds/459243/) | ButtonPress | Keegan_Miner | `button_press__1` |
| [473698](https://freesound.org/people/Joao_Janz/sounds/473698/) | City Noise Inside Apartment | Joao_Janz | `amb_room_city_loop` |
| [473723](https://freesound.org/people/Joao_Janz/sounds/473723/) | Kitchen Ambience During Daytime | Joao_Janz | `amb_room_city_loop` |
| [477511](https://freesound.org/people/Joao_Janz/sounds/477511/) | Amplifier Snap Button 1 3 | Joao_Janz | `button_press__2` |
| [477512](https://freesound.org/people/Joao_Janz/sounds/477512/) | Amplifier Snap Button 1 2 | Joao_Janz | `button_press__3`, `power_off__2`, `wall_on__1` |
| [477621](https://freesound.org/people/Joao_Janz/sounds/477621/) | Power Cord Plug 1 2 | Joao_Janz | `plug_mains_in__1` |
| [477628](https://freesound.org/people/Joao_Janz/sounds/477628/) | Power Cord Plug 1 1 | Joao_Janz | `plug_mains_in__2` |
| [477641](https://freesound.org/people/Joao_Janz/sounds/477641/) | Power Cord Unplug 1 2 | Joao_Janz | `plug_mains_out__1` |
| [477684](https://freesound.org/people/Joao_Janz/sounds/477684/) | Sony Vintage Casette Player Button Snap 1 1 | Joao_Janz | `button_press__4` |
| [485111](https://freesound.org/people/Joao_Janz/sounds/485111/) | Glass Door Closing 1 1 | Joao_Janz | `glass_open__1`, `glass_open__2`, `glass_open__3`, `glass_shut__1`, `glass_shut__2`, `glass_shut__3` |
| [499077](https://freesound.org/people/16FPanskaVyskocil_Tom/sounds/499077/) | USB, plugged in | 16FPanskaVyskocil_Tom | `plug_small_in__3`, `key_plug__1` |
| [499078](https://freesound.org/people/16FPanskaVyskocil_Tom/sounds/499078/) | USB, plugged out | 16FPanskaVyskocil_Tom | `key_eject__1` |
| [504146](https://freesound.org/people/Joao_Janz/sounds/504146/) | Opening And Closing DVD Case 1 3 | Joao_Janz | `latch_open__1`, `latch_shut__1`, `latch_shut__2`, `card_in__2`, `glass_open__2` |
| [504159](https://freesound.org/people/Joao_Janz/sounds/504159/) | Table Lamp Flip Switch On 1 8 | Joao_Janz | `wall_on__1` |
| [504658](https://freesound.org/people/rothgarblue/sounds/504658/) | Nintendo DS cartridge removal and insertion | rothgarblue | `slot_in__1`, `slot_in__2`, `slot_in__3`, `slot_out__1`, `slot_out__2`, `slot_out__3` |
| [511653](https://freesound.org/people/lartti/sounds/511653/) | asus dvd drive open & close | lartti | `drive_in__1`, `drive_in__2`, `drive_in__3`, `drive_out__1`, `drive_out__2`, `drive_out__3` |
| [511657](https://freesound.org/people/lartti/sounds/511657/) | moving tiny metallic box | lartti | `metal_set__1`, `metal_set__2`, `metal_set__3` |
| [513807](https://freesound.org/people/lartti/sounds/513807/) | putting pencil sharpenet to pencil box | lartti | `key_lie__3` |
| [513809](https://freesound.org/people/lartti/sounds/513809/) | putting stapler to table | lartti | `part_set__4` |
| [513810](https://freesound.org/people/lartti/sounds/513810/) | putting recorder at the top of laptop | lartti | `plug_drop__4` |
| [551315](https://freesound.org/people/Firecat_the_potato_YT/sounds/551315/) | USB insert | Firecat_the_potato_YT | `plug_small_in__1`, `plug_small_in__2`, `plug_small_out__2`, `plug_lan_in__1`, `plug_lan_in__3`, `key_plug__2` |
| [551578](https://freesound.org/people/Joao_Janz/sounds/551578/) | Thick Hard Lay Down Wood Table 15 | Joao_Janz | `case_set__1`, `case_set__2`, `case_set__3`, `wall_on__1` |
| [552444](https://freesound.org/people/Joao_Janz/sounds/552444/) | Small Hard Lay Down Wood Table 06 | Joao_Janz | `part_set__3` |
| [563995](https://freesound.org/people/Joao_Janz/sounds/563995/) | Xbox 360 Connecting Power Cable | Joao_Janz | `plug_power_in__1`, `plug_power_in__2`, `plug_power_in__3`, `plug_power_out__1`, `plug_power_out__2`, `plug_power_out__3` |
| [577508](https://freesound.org/people/superA20102/sounds/577508/) | USBSounds | superA20102 | `latch_open__2`, `latch_open__3`, `latch_shut__4` |
| [615424](https://freesound.org/people/RobSp1derp1g/sounds/615424/) | USB Drives | RobSp1derp1g | `key_take__1`, `key_take__2`, `key_take__3`, `key_lie__1`, `key_lie__2`, `key_lie__4` |

## The server rack

The sounds of the rack are new cuts and layers of the clips above. No new clip was taken, so the owner's check covers them all.

| Cue | Clips |
|---|---|
| `rail_out`, `rail_in`, `rack_roll` | 123627, 184309, 184312 |
| `rail_latch` | 56246, 118610 |
| `server_home` | 56246, 118610, 123625 |
| `lid_off` | 123627 |
| `lid_on` | 59810, 123625 |
| `shroud_off`, `shroud_on` | 123011, 504146 |
| `caddy_out` | 56246, 118610, 511653 |
| `caddy_in` | 118610, 511653, 511657 |
| `supply_out` | 123627, 563995 |
| `supply_in` | 123625, 563995 |
| `fan_out` | 123011, 155544, 159342, 551315 |
| `fan_in` | 123011, 155545, 551315, 552444 |
| `rack_stop` | 511657, 551578 |
| `breaker_trip` | 118610, 577508 |
| `breaker_set` | 118610, 477511, 477512, 477684 |
| `amb_rack_hum_loop` | 211994 |
| `amb_aircon_loop` | 191580 |
