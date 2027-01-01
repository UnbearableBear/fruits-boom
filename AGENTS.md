# Notes for coding agents

Only what the code, `package.json`, README.md and ARCHITECTURE.md do not show. Read ARCHITECTURE.md before adding a file, a color or a control.

## Working here

- Run `npm run check` and `npm test` after each change.
- Import from `vite-plus` and `vite-plus/test`, never from `vite` or `vitest`.
- Never silence a `game/*` or `import/no-cycle` lint error, or skip the pre-commit hook: move the code instead.
- `main` is protected: open a pull request. Only the maintainer merges, and each merge goes online.
- Everything is in English.

## Traps

- No animation library: it would bring a second clock beside `step(dt)`.
- Phones, and Firefox above all, are slow with moving shapes (`fill`, `stroke`, `clip`) and with images repainted on every frame. Use `drawStill()` or `drawDisc()`.
- Firefox stays slow for good after too many large images: free them with `freeCanvas()`, and do not repaint everything on each resize event.
- No `_headers` or `_redirects` in `public/`: offline mode downloads every file of `dist/`, and would fail to install.

## Choices of the maintainer

- The players are 3 to 6 years old and cannot read: no words outside the settings panel, except the name of the game.
- Real recorded sounds only: nothing metallic or synthetic, no voices, no burps or farts. No notes or melody during the game: the only music is on the first screen. Trees are silent, and there is no applause on streaks.
- Only rotten fruits leave splashes on the screen.
- Everything breaks in the same way (`world/explosion/`): it explodes, along the exact path of the finger when slashed, or along cracks when tapped. Only cracks crackle. The pieces keep the skin of the fruit: no view of the inside.
- Flying fruits can be slashed or tapped. So can the words of the title, which also do it by themselves as an example. The sun and the moon also react to a tap, with sparks like a small firework, four quick taps on the sun bring the giant fruit, and five end the round as if all the fruits had been cut. Everything else is slashed.
- Fireworks stay thin and behind the landscape. There are none during the game, except these sparks: they are the first reward after it, and the more fruits, the longer (40 seconds at most), denser and larger the show. They are slow and contemplative, even the final bouquet. No fruits: one little rocket.
- Flowers in the fireworks tell how good the round was: a simple, pale daisy from 70%, a pink cosmos with a leaf from 90%, a large dahlia of all colors at 100%. They add up: 100% shows all three, one after the other, from the simplest to the most beautiful, which has a small heart on each side. Each is alone in the sky, and never anywhere else.
- After a round, in this order: the night falls while the moon rises, the fireworks with their final bouquet, then the day comes back on the first screen. No rainbow, and no glass of juice.
- During the fireworks, there is no play button and no settings: only a thick arrow in their corner, which goes to the first screen at once. No characters.
- Pastel cartoon style, in an original world: no existing characters.
- Two kinds of buttons: thick ones that sink for the children, flat ones for the settings.
- Already tried and rejected: vibrations, a hand showing the gesture, a child lock, congratulation messages.
