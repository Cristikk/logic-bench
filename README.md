# Logic bench

A practice game for control logic and PLC basics, with genset and panel jobs. You get a job in plain words and wire it with logic gates, latches, timers, counters and level switches. The test shows you where it goes wrong. When it passes, you get your own circuit as a ladder rung or as CODESYS code.

## Get it

- **[Open it in the browser](https://cristikk.github.io/logic-bench/)**, on a computer or a phone. Nothing to install.
- **[Download it for Windows](https://github.com/Cristikk/logic-bench/releases/latest/download/Logic-bench-Setup.exe)** (64-bit Windows 10 or 11, about 100 MB). It works without internet and needs no administrator rights.

Windows shows "Windows protected your PC" when you open the installer, because it isn't signed. Choose **More info**, then **Run anyway**. The browser version is the same game.

Your progress stays on your own device. To update the Windows app, install the new version over the old one. The progress stays.

![A first try at the AMF job: the test marks in red where the breakers and the start signal are wrong](screenshot.png)

## Why

I work on diesel engines and gensets, and I'm teaching myself PLC and automation. This is where I practise the logic part.

## What it trains

- 70 jobs in eight levels. The first four are pure logic: warm-up, panel logic, genset logic and memory. The other four run in real time: timers, latches and counters, analog values, and sequences such as start attempts, two gensets on one bus and a whole AMF.
- The blocks are the usual ones: RS, SR, TON, TOF, TP, rising edge, counter, and a level switch with hysteresis. You set their numbers yourself.
- The clock runs live. Flip a switch or change the tank level, and watch the timers count.
- Jobs come back with other wiring and other numbers, 394 versions in total. A sensor is `VOLT_OK` one time and `VOLT_FAULT` the next, so you have to think about NO and NC every time.
- A failed test takes you to the wrong row of the truth table, or to the moment in the timing diagram.
- Hard mode gives you NAND gates only in the first four levels.

## How it was made

I gave the brief: exercises like [Nandgame](https://nandgame.com), but shuffled and close to ComAp and DSE logic, later with latches and timers as in a genset controller. Claude, Anthropic's AI, wrote the code and the job texts.

`index.html` is the whole game, one file that loads nothing from the internet. The Windows app is a window around it, made with Electron.

- `python3 build.py` puts `src/` together into `index.html` after a change.
- `npm run check` checks the logic: every version has a solution that passes, the ladder rung always agrees with the gates, and wrong circuits get caught.
- `npm install`, then `npm start` opens the app from this folder, and `npm test` tries it out.
- GitHub builds the installer after every change. It installs it on a Windows machine, solves two jobs, restarts the app, uninstalls it, and tries an update from the last release. A new release only gets the download if all of that works.

The fonts are Barlow and Bebas Neue, under the SIL Open Font License (see `src/fonts`).

## Limits

The jobs are simplified, and the CODESYS code has not been tried in CODESYS yet. A real panel also needs proper safety circuits, so don't copy these into one.
