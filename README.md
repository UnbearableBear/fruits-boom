# Fruits Boom

A fruit-slicing web game for young children (3 to 6 years old). No account, no ads, no tracking, and nothing to read during the game.

It runs in any recent browser, on phones, tablets and computers. It can be added to the home screen, and works offline after the first visit.

![A giant fruit being sliced](docs/giant.png)

## Getting started

You need [Node.js](https://nodejs.org) 26 or newer. With [mise](https://mise.jdx.dev), `mise install` gets the right version.

```sh
npm install
npm run dev
```

| Command           | What it does                                  |
| ----------------- | --------------------------------------------- |
| `npm run dev`     | Starts the development server                 |
| `npm run check`   | Checks the formatting, the code and the types |
| `npm test`        | Runs the tests (needs Google Chrome)          |
| `npm run build`   | Builds the game in `dist/`                    |
| `npm run preview` | Serves the built game, including offline mode |

## Hosting

`npm run build` produces a static site: put the contents of `dist/` on any web host, in any folder. HTTPS is required to install the game and to play offline.

The official version is on Cloudflare Workers, at [fruits-boom.com](https://fruits-boom.com). GitHub Actions puts each change of `main` online once the tests pass (`.github/workflows/ci.yml`). To host your own copy the same way, change the domain in `wrangler.jsonc` and add the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets to your repository.

## For parents

- Add the game to the home screen, then start it from there to play in full screen.
- A web page cannot fully block the Back button or the swipes that leave the game. To keep a child in the game, use screen pinning on Android, or Guided Access on iPhone and iPad.
- The button in the bottom right corner opens the settings: the difficulty, which adapts after each round by default, and the sound.

## How it works

TypeScript and a single canvas, without a framework or any runtime dependency. The toolchain is [Vite+](https://viteplus.dev).

| Files in `src/`                                                                   | Role                                                                     |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `main.ts`, `loop.ts`                                                              | Startup, then the `step()` and `draw()` loop, and resizing               |
| `state.ts`, `view.ts`                                                             | Game state, and screen metrics                                           |
| `round.ts`                                                                        | A round: plan, countdown, launches, speed and results                    |
| `slicing.ts`, `silhouette.ts`, `giant.ts`, `outline.ts`, `pop.ts`, `explosion.ts` | Cutting the fruits along the stroke, the giant fruit, and the explosions |
| `input.ts`, `cursor.ts`                                                           | Fingers and mouse                                                        |
| `fruits.ts`, `faces.ts`                                                           | Fruits and their faces                                                   |
| `scenery.ts`                                                                      | Landscape, clouds, and the sun and moon, which cast stars                |
| `title.ts`                                                                        | The name of the game, on the home and results screens                    |
| `cocktail.ts`                                                                     | The glass of juice of the results                                        |
| `effects.ts`, `sprites.ts`                                                        | Particles and fireworks                                                  |
| `hud.ts`, `buttons.ts`, `settings-panel.ts`                                       | Countdown, buttons and settings panel                                    |
| `difficulty.ts`, `storage.ts`                                                     | Levels, automatic adjustment, and saved settings                         |
| `audio.ts`                                                                        | Which sound is played, when and how loud                                 |
| `platform.ts`, `service-worker.js`                                                | Full screen, screen always on, Back button and offline mode              |

## Contributing

Changes go through a pull request to `main`, merged by the maintainer. Run `npm run check` and `npm test` first. [AGENTS.md](AGENTS.md) sums up the code conventions and the design choices.

## License

The code and the artwork are under the [MIT license](LICENSE). The sounds are in the public domain (CC0) and the Lilita One font is under the OFL: see [CREDITS.md](CREDITS.md).
