# Remix Run

A one-thumb dodge game that takes place inside [God's Remix](https://github.com/radgoul/gods-remix-viewer). Pick a Milady or Remilio box doll, run across the checkerboard, and don't let the shapes get you.

**Play:** https://radgoul.github.io/remix-run/

**Play without internet:** download [REMIX-RUN.html](REMIX-RUN.html) and open it. That one file is the whole game.

![Remix Run on a phone](screens.png)

## How to play

- Drag to move, tap or flick up to jump. On a computer: arrows and space.
- A shape hits you or you fall through a missing square: the run is over.
- Land on top of a shape to bounce. +10, then +20, +30 for more in a row.
- Last 22 seconds and the world remixes into another one of the 512. The game remembers which ones you outran.

The worlds are the real pieces: sky, mountains, floor, shapes and orbits come from the original 2023 art code and each token's own seed.

## Bring your own doll

"Add your own" on the pick screen takes a `.glb` or `.vrm` character saved in [Boxmates](https://radgoul.github.io/boxmates/). The file is read on your device and stays in your browser.

## Change it

`src/` is the readable code, `data/` the characters and music. `npm install` and `npm run build` make the game again.

## Credits and license

Art and original code of God's Remix: Remilia, credited to ccccaa on the original mint page. Characters: Toybox Closet and BROBOX. Music made with ACE-Step 1.5. Drawn with three.js and meshoptimizer (MIT).

Everything here is under the Viral Public License, see [LICENSE.txt](LICENSE.txt): do what you like, and pass it on under the same license.

This is a fan project, not an official Remilia one.

```
⠀  ⠀⣠⠶⠾⠟⠃⠀⠀⠀⠀⠀⠀⠈⠙⠳⣆
    ⣤ ⠁⠀⠀⠀⠀⠀⠀⠀⠀⠀ ⢠ ⣶⣶
⠘⠁ ⢶⢾⣯⣍⡁⠀⠀⠀⠀  ⢰ ⣨⣿⢸⠄
⣠⢾ ⣾⣿⣿⣷⠀⠀⠀⠀     ⢠ ⣿⡿⡎
⠃⢹ ⢿⣿⡟⣹⠀⠀⠀     ⠀⠘ ⣉⣑⠁
  ⠀⠙ ⣤⠔⠋
```
