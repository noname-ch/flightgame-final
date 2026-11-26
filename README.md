# Flightgame

The release of Flightgame: fly the **Airbus A320** in the game's world, with its 3D flight deck, the FCU and
autopilot, the MCDU, the overhead panel and its working systems.

Every other aircraft is already in the start screen, stamped **Work in Progress**: they are being finished in
[flightgame-fly](https://github.com/noname-ch/flightgame-fly) and come into this release one by one.

Play it: https://noname-ch.github.io/flightgame-final/

## How it is put together

This repo adds very little of its own. The flying is the fly page, a git submodule (`fly/`), and the world (airports,
runways, 3D ground, models, liveries) is the game inside it (`fly/flightgame/`). Ours:

- `src/final.js`: the released types (`RELEASED`, now `['A320']`). Other types get the stamp and cannot be picked;
  a link with `?type=`, a saved pick or a take-over of another type starts in the A320 instead. The look switch.
- `css/final.css`: the Work in Progress stamp and the **Paper** look: the screens around the flying as a printed
  form (off-white paper, black ink, hairline rules, one red, Helvetica, no shadows or pictograms). The aircraft's own
  displays stay as built. **Night** is the fly page's own look; the switch is in the start screen's header.
- `tools/build_index.py`: builds `index.html` from `fly/index.html` (base `fly/flightgame/`, our two files added).
- `test/shot.mjs`: headless Chrome (muted): screenshots of the start screen and the A320 flying into `test/shots/`;
  fails on a script error, a missing file, or a Work in Progress card that can be picked.

To release another aircraft, add it to `RELEASED` in `src/final.js`.

## Run it

    git clone --recurse-submodules https://github.com/noname-ch/flightgame-final.git
    cd flightgame-final
    python -m http.server 8000        # then open http://localhost:8000/

## Update to the newest fly page and game

    git submodule update --remote --recursive fly
    python tools/build_index.py
    node test/shot.mjs                # look at test/shots/*.png
