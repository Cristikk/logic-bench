# Logic bench

A practice game for control logic, with genset and panel jobs. You get a job in plain words, wire it with logic gates, flip the switches and test every row of the truth table. When all rows pass, the page draws your circuit as a ladder rung.

## Get it

- **[Open it in the browser](https://cristikk.github.io/logic-bench/)**, on a computer or a phone. Nothing to install.
- **[Download it for Windows](https://github.com/Cristikk/logic-bench/releases/latest/download/Logic-bench-Setup.exe)** (64-bit Windows 10 or 11, about 100 MB). It works without internet and needs no administrator rights.

Windows shows "Windows protected your PC" when you open the installer, because it isn't signed. Choose **More info**, then **Run anyway**. The browser version is the same game.

Your progress stays on your own device.

![A job with its truth table, the wired gates and the ladder rung](screenshot.png)

## Why

I work on diesel engines and gensets, and I'm teaching myself PLC and automation. This is where I practise the logic part.

## What it trains

- 39 jobs in four levels: warm-up, panel logic, genset logic and memory (seal-in, latches).
- The wiring is shuffled, 133 versions in total. The same job comes back with other sensors, for example `VOLT_OK` one time and `VOLT_FAULT` the next, so you have to think about NO and NC every time.
- After a failed test you can step through the wrong rows.
- Your own circuit is drawn as contacts and a coil, and it follows the switches.
- Hard mode gives you NAND gates only.

## How it was made

I gave the brief: exercises like [Nandgame](https://nandgame.com), but shuffled and close to ComAp and DSE logic. Claude, Anthropic's AI, wrote the code and the job texts.

`index.html` is the whole game, one file with no outside addresses. The Windows app is a window around it, made with Electron.

- `python3 build.py` puts `src/` together into `index.html` after a change.
- `npm run check` checks the logic: every wiring has a solution that passes all rows, the ladder rung always agrees with the gates, and wrong circuits get caught.
- `npm install`, then `npm start` opens the app from this folder, and `npm test` tries it out.
- GitHub builds the installer when a version tag is pushed. It installs it on a Windows machine, solves a job, restarts the app and uninstalls it, and puts the download online only if all of that works.

The fonts are Barlow and Bebas Neue, under the SIL Open Font License (see `src/fonts`).

## Limits

The jobs are simplified and there are no timers yet. A real panel also needs proper safety circuits, so don't copy these into one.
