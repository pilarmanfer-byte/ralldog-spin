# Ralldog Spin

A browser game for one or two players. You are a ragdoll dog on an inflatable ride, and a bored cat is spinning two padded arms at you. Jump the low one, duck the high one, and enjoy the flight when you miss.

**[Play it here](https://rodesdecarro.github.io/ralldog-spin/)**

There are no lives and no game over. Getting hit only resets your streak.

## Controls

| | Move | Jump | Duck |
|---|---|---|---|
| 1 player | ← → or A D | ↑, W or Space | ↓ or S |
| 2 players, left dog | A D | W | S |
| 2 players, right dog | ← → | ↑ | ↓ |
| Touch screen (1 player) | ◀ ▶ buttons | green button | orange button |

While you are flying, left and right steer the fall, and jump gets you up early. Esc returns to the menu.

## Scoring

| | Points |
|---|---|
| Dodge an arm | 1 |
| Dodge it at the last moment | 2 extra |
| Grab a bone | 3 |
| Hit a dove while flying | 5, and a second launch |

The arms are colour coded: **green means jump, orange means duck**. Watch the cat, too. As your streak grows it starts to reverse, sneeze, nap, dance and swap the arms around. Easy only has the gentler tricks.

## Running it locally

Download the files and open `index.html` in a browser. There is nothing to install or build.

## Changing the game

It is plain HTML, CSS and JavaScript, drawn on a 2D canvas with no libraries. The sounds are generated in code.

- `index.html`: the page, menu and touch buttons
- `style.css`: how they look
- `game.js`: the game itself

The settings are at the top of `game.js`, each with a comment. Good ones to start with:

- `SPEEDS`: arm speed, and how often the cat plays tricks, for each difficulty
- `HIT_WINDOW`: how forgiving the arms are (smaller is kinder)
- `LAUNCH`: how hard a hit throws you
- `DOVE_LIFT`: how high a dove sends you
