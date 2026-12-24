# The Moth Hour

![Wren at the gate of Lanternmere](docs/gate.jpg)

A third-person stealth game for the browser, built with Three.js. Silas Vray, a broker of other people's secrets, is hosting a gala at his lakeside estate. You are Wren. Get in, deal with Vray, and leave.

The story, characters, estate, art and sound are original. Every texture, figure and sound is generated in code, so there are no asset files.

## Play

    python3 -m http.server 8000

Then open http://localhost:8000. There is nothing to build, and Three.js is in `vendor/`. Opening `index.html` straight from disk will not work, because browsers block modules there.

| Key | Action | Key | Action |
| --- | --- | --- | --- |
| WASD, Shift | Move, run | Q | Throw a marble |
| C | Crouch | Tab or V | Hush: sense people through walls |
| E | Use, change outfit | 1, 2, H | Draw pistols, holster |
| F | Subdue from behind | Mouse | Look, right to aim, left to fire |
| G | Drag a body | R, Esc, M | Reload, pause, mute |

![Using Hush in the corridor](docs/hush.jpg)

## How it works

- **Outfits.** Evening coat, steward, gardener and warden each open different parts of the estate. People marked with an eye know their own staff and will see through you up close.
- **Suspicion has a reason.** Trespassing gets you escorted out. Violence, or an outfit the wardens are looking for, gets you shot at.
- **Wardens talk.** A warden needs a moment to radio in. Stop them first and the alarm never goes out. Otherwise they converge, then search, then stand down but stay warier.
- **Light and cover.** You are harder to notice in the dark. Shoot out lanterns, cut the breaker, or crouch in ferns.
- **Vray keeps a routine** through the hall, library, study and terrace. Each stop has its own opportunity.

## Code

| File | Role |
| --- | --- |
| `js/config.js` | Outfits, zones, cast, routes and balance numbers |
| `js/level.js`, `textures.js` | The estate and its painted surfaces |
| `js/world.js` | Collision, line of sight, A* navigation |
| `js/stealth.js`, `npc.js` | Perception, alarm, behaviour states |
| `js/player.js`, `weapons.js`, `interact.js` | What Wren can do |
| `js/character.js`, `ui.js`, `audio.js` | Figures and animation, HUD, sound |
| `js/main.js` | Mission states, loop, rendering |

## Tests

These need Playwright with Chromium, and a server on port 8123.

    python3 -m http.server 8123 &
    node tests/scenarios.js   # plays each mechanic by stepping the simulation
    node tests/input.js       # drives the page with keyboard and mouse

The first version of this repository was a one-shot demo. Its prompt is in `gpt-convo.md` and its code is in the git history.
