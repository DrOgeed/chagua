# Chagua

**Can't decide? Your fingers already know.** ([Play it](https://drogeed.github.io/chagua/))

[![Four kanga cloths on a clothesline, one for each thing you could eat tonight](assets/share.png)](https://drogeed.github.io/chagua/)

*Chagua* is Swahili for "choose". Type a question and your options. Two at a time they appear as kanga cloths, and you tap the one you want, fast. After about half a minute Chagua tells you what you want most, how sure it is, and which two you could not choose between.

- **Yes or no?** A coin decides, and how you react to it is the answer.
- **More than one of you?** Pass the phone around. It finds the choice nobody minds.
- **Pictures instead of words** work too.
- **Ten languages:** English, Kiswahili, Français, Español, Português, العربية, हिन्दी, 中文, Bahasa Indonesia, Русский.
- **Private.** There is no account and no server. Apart from loading its own files, the page tells the browser to block every connection, so what you type stays on your device.
- **Works offline.** On a phone, choose "Add to Home Screen" in the browser menu.

It shows what you want, not what is wise. Sleep on the big ones.

## Why hesitation?

When two things are equally good, choosing takes longer. [Krajbich, Armel and Rangel (2010)](https://doi.org/10.1038/nn.2635) had 39 people rate snacks and then choose between them. In their data:

| Difference in rating | Median time to choose |
|---|---|
| 0 | 1.94 s |
| 1 | 1.87 s |
| 2 | 1.75 s |
| 3 | 1.53 s |
| 4 | 1.41 s |
| 5 | 1.38 s |

The fastest third of their choices matched their own ratings 88% of the time, the slowest third 67%. Faster was better for 35 of the 39 people. (`node evidence/hesitation.js`)

## How it works

Each choice is treated as a [drift-diffusion](https://en.wikipedia.org/wiki/Two-alternative_forced_choice#Drift-diffusion_model) race: the more you prefer one option, the faster and surer the tap. Chagua keeps 900 guesses about you, each with a liking for every option, your caution and your tapping speed, and reweighs them after every tap. The next pair is the one that two of those guesses would argue about. It stops when it is sure enough. The warm-up with the suns measures how fast your fingers are.

**How much does the timing add?** A little. The test below answers each duel with a real choice, and its real time, from the lab data. The settings were tuned on half of the people and tested on the other half:

| 12 taps, 3,800 sets | Finds the favourite, 4 options | 5 options |
|---|---|---|
| By chance | 25% | 20% |
| Taps only | 72.1% | 65.6% |
| Taps and hesitation | 74.3% | 67.8% |

That is 2.3 points more (standard error 0.9). The taps do most of the work. Hesitation mostly tells how strongly you feel. (`node evidence/replay.js 4` and `node evidence/replay.js 5`; a few minutes each)

The lab used snacks and a computer, not life decisions and a phone, so take the percentages as a guide.

## Change it

Plain JavaScript, no dependencies. Edit `src/`, then:

```console
python3 build.py                      # writes index.html, sw.js and assets/
node --test test/engine.test.js
python3 -m http.server                # open http://localhost:8000
```

To add or correct a language, edit `src/i18n.js`. The translations have not been checked by native speakers yet, so corrections are welcome.

## Credits

Copyright 2026 Edwin Mwema Ogeto. You are welcome to play, read the code and suggest changes. No licence to reuse it elsewhere has been chosen yet.

The [Rubik](https://github.com/googlefonts/rubik) typeface is included under the [SIL Open Font License](assets/fonts/OFL.txt). The lab data comes from the [glamlab repository](https://github.com/glamlab/gaze-bias-differences) and is downloaded when you run the scripts, not stored here.
