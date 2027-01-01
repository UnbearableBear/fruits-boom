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
- Real recorded sounds only: nothing metallic or synthetic, no voices, no burps or farts. No notes or melody during the game: the only music is on the first screen and at the final party. Fireworks and trees are silent, and there is no applause on streaks.
- Only rotten fruits leave splashes on the screen.
- Everything breaks in the same way (`world/explosion/`): it explodes, along the exact path of the finger when slashed, or along cracks when tapped. Only cracks crackle. The pieces keep the skin of the fruit: no view of the inside.
- Flying fruits can be slashed or tapped. So can the words of the title, which also do it by themselves as an example. The sun and the moon also react to a tap, four quick taps on the sun bring the giant fruit, and five end the round. Everything else is slashed.
- Fireworks stay thin, rare during the game, and behind the landscape.
- The results screen only shows the glass, the play button and the party: no characters, and no name of the game.
- Pastel cartoon style, in an original world: no existing characters.
- Two kinds of buttons: thick ones that sink for the children, flat ones for the settings.
- Already tried and rejected: vibrations, a hand showing the gesture, a child lock, congratulation messages.
