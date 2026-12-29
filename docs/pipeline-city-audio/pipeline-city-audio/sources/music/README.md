# Pipeline City music
The game plays a score (`src/app/audio/band/`) from the notes of one file per instrument. These scripts make the notes.

Needs numpy and ffmpeg with libvorbis. The render is the same each time (fixed seeds).
```
python3 gen_band.py      # the instruments -> public/audio/music/band/, src/app/audio/tokens/band.ts, band.json (measurements)
python3 build_spec.py    # public/audio/music/music-spec.json, the list of the files
python3 ../build_manifest.py
```
- `instruments.py`: the electric piano, the leads, the bass, the drums and the room, as they sound in the sketch the owner chose.
- `gen_notes.py` with `mlib.py`: the older event notes and stingers (`notes/`). It writes next to its own folder: copy it to `<dir>/sources/` first. `checks.json` has their measurements.

After a change of the instruments, the score or the desk, run `node tools/music-render.mjs`: it plays each state of the game and prints its loudness.
