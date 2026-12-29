"""Writes public/audio/music/music-spec.json: the list of the music files. The rules of the music are in the game's code (src/app/audio/band/), its numbers in
mix-tokens.json. Run after gen_band.py (and gen_notes.py): python3 build_spec.py"""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__)); MUSIC = os.path.join(HERE, "..", "..", "..", "..", "..", "public", "audio", "music")
KEYS = ["F", "C", "G", "D", "A", "E", "B", "Fs", "Cs", "Gs", "Ds", "As"]   # level order
ROLES = {
 "keysSoft": "electric piano, a soft touch: the chords", "keysHard": "electric piano, a hard touch: the first chord of a bar, and a lead",
 "pluck": "plucked lead", "vibes": "vibraphone lead", "bass": "round bass", "drums": "soft drum, brush taps, brush draws, hats", "room": "the echo of the room (a convolver's impulse)"}
spec = {
 "version": "2.0 (2026-12-29)", "direction": "Night shift",
 "format": {"container": "ogg", "codec": "vorbis", "sample_rate": 48000, "note": "One file per instrument: its notes one after the other. src/app/audio/tokens/band.ts says where each starts."},
 "transposition": {"approach": "the game plays the score in the level's key; a note comes from the nearest one in the file, two semitones away at most", "keys_in_level_order": KEYS},
 "layers": {k: {"file": f"band/{k}.ogg", "role": v} for k, v in ROLES.items()},
 "notes": {
   "pluck": {"file": "notes/music_note_pluck_{NOTE}.ogg", "range": "C3..C6 chromatic (37)", "use": "build + flow event notes"},
   "glint": {"file": "notes/music_note_glint_{NOTE}.ogg", "range": "C5..C7 chromatic (25)", "use": "payout fans, ecc, net, bill paid"},
   "low":   {"file": "notes/music_note_low_{NOTE}.ogg", "range": "C2..C3 chromatic (13)", "use": "drop, expire, cable unplugged (with pluck)"},
   "levelup": {"file": "notes/music_levelup_{KEY}.ogg", "use": "the chord under the level-up stinger"},
   "fault":   {"file": "notes/music_fault_{KEY}.ogg", "use": "a hard failure"}},
 "mix": {"cue_gain_db": {"pluck": 2.0, "glint": 0.0, "low": 1.0, "levelup": 0.0, "fault": 0.0}, "levelup_with_sfx_db": -6.0},
 "voices": {"cue_max": 8},
 "manifest": [{"path": f"{d}/{f}", "bytes": os.path.getsize(os.path.join(MUSIC, d, f))} for d in ("band", "notes") for f in sorted(os.listdir(os.path.join(MUSIC, d))) if f.endswith(".ogg")],
}
json.dump(spec, open(os.path.join(MUSIC, "music-spec.json"), "w"), indent=1)
print(len(spec["manifest"]), "files,", round(sum(r["bytes"] for r in spec["manifest"]) / 1e6, 2), "MB")
