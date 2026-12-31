# Architecture

The code is sorted into layers. Each one only imports from itself and from the layers under it, so a change never has effects further down.

| Layer in `src/` | What it holds                                                                            | May know                               |
| --------------- | ---------------------------------------------------------------------------------------- | -------------------------------------- |
| `app/`          | The game loop, the fingers and the mouse, and what connects the features                 | everything below                       |
| `features/`     | One folder for each part of the game: `title`, `round`, `results`, `settings`, `scenery` | everything below, but no other feature |
| `world/`        | What the features share: the state, the fruits, cuts, explosions, particles and sounds   | everything below                       |
| `ui/`           | Buttons and outlined text, which know nothing about the game                             | everything below                       |
| `engine/`       | The browser: canvas, images painted once, audio, saved settings, full screen             | `design`, `lib`                        |
| `design/`       | The palette, the names of the colors, the font and the movements                         | `lib`                                  |
| `lib/`          | Math, geometry and canvas helpers                                                        | nothing                                |

`main.ts` starts everything. `assets/` holds the sounds, the font and the style sheet.

**Where does new code go?** In the feature that needs it. Move it down to `world/` or `ui/` once a second feature needs it too. When two features have to react to each other, connect them in `app/`: `startGame()` closes the settings, starts a round, then forgets the title.

## Design system

Colors have two levels, like the design tokens of the web:

1. `design/palette.ts` has the **primitive** colors, in scales such as `green[300]`. Only `design/` uses them.
2. The other files of `design/` give them a **meaning**: `color.ink`, `levelColors.easy`, `fruitColors.kiwi.seed`. This is what the rest of the code uses.

Everything else that makes the look has a name too:

- `design/sizes.ts`: the size of the controls on any screen, text, corners, lines and confetti. `fitScreen(controlSize.large)` gives a size that suits the screen.
- `design/motion.ts`: five durations, from `instant` to `grand`, and the curves. `progress(age, duration.normal)` tells how far something is.
- `design/type.ts`: the font.

The rhythm of the game, such as the time between two fruits, is not a matter of look: it stays with the rules of the game. So do sizes that only make sense inside one picture, as constants with a name.

To change the look of something, change what its name points to. Add a color to the palette only if none is close enough.

- Two kinds of buttons, on purpose: the thick ones of `ui/button.ts` are for children and sink under the finger, and the flat ones, like the settings icon of `ui/flat-button.ts`, are for grown-ups.
- Everything is drawn on the canvas except the settings, a `<dialog>`: the browser brings the keyboard, the focus and the screen readers, without any library. `panel.css` has its layout. Its colors, font and durations come from `src/design/`, as CSS variables set by `panel.ts`. Its animations are the only ones outside `step(dt)`: the game does not depend on them.
- All text goes through `setFont()` or `outlinedText()`.
- The landscape has its own softer greens, `moss`: the fruits have to stand out.
- With `npm run dev`, `/styleguide/` shows all of this, drawn by the code of the game. Add new pieces to it. It is never built.

## What enforces it

| Rule                                                                     | Checked by                              |
| ------------------------------------------------------------------------ | --------------------------------------- |
| Layers, features that ignore each other, no runtime dependency           | `game/layers` in `lint/architecture.ts` |
| No circular imports                                                      | `import/no-cycle`                       |
| No color outside the palette, no font outside `design/type.ts`           | `game/colors`, `game/fonts`             |
| No raw line width, screen size or duration, in the usual spellings       | `game/sizes`, `game/motion`             |
| No unused file, export or dependency                                     | [knip](https://knip.dev)                |
| No unused or duplicate color, no unused sound, same sky color everywhere | `tests/design.test.ts`                  |

All but the tests run with `npm run check`, before each commit (`.vite-hooks/pre-commit`, installed by `npm install`). CI runs everything on each pull request, and nothing goes online if it fails.
