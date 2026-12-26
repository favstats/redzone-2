# Red Zone 2

A side-scrolling 2.5D survival shooter for the browser that turns into a first-person one whenever you like, and the sequel to [Red Zone](https://github.com/favstats/redzone).

**[Play it in your browser](https://favstats.github.io/redzone-2/)**

![The Necromancer makes an entrance](shots/entrance.jpg)

**The year is 2048.** You are Captain Favnon Peng. A year ago you held Sector 7 on the edge of the Red Zone, a wasteland overrun by mutated creatures and rogue AI constructs. The outpost still stands. The Zone has grown over its walls, and it wants the cure back.

## Play

Go to [favstats.github.io/redzone-2](https://favstats.github.io/redzone-2/). There is nothing to install. You need a mouse, a keyboard and a browser with WebGL 2. The first few seconds are spent sculpting the models.

| Input | Action |
| --- | --- |
| W A S D | Move |
| Mouse, left click | Aim, fire |
| Shift, Space | Sprint, dash |
| R | Reload |
| 1 to 8, wheel | Switch weapon |
| T, Tab | Place turret, change turret type |
| B, V, M | Barricade, vines, mine |
| H | Healing platform for companions |
| Q | Special ability |
| C | Look through the Captain's eyes, and back |
| K | Skill tree |
| F | Damage numbers |
| Esc | Pause |

## What carried over

Eight weapons, five turret types, barricades, vines, mines, healing platforms, the animal companions with their lines, graves and Dolphin revivals, combos and power mode, three bosses, weather, hazards, night mode, the skill tree and achievements.

![A wave in the rail yard](shots/rail-yard.jpg)

## The way out

![Holding the ring until the bridge comes down](shots/bridge.jpg)

**One long strip, never the same twice.** Hold a zone through its waves and the way on opens. The yard, the rail yard, the hospital, the docks and the nest each have their own ground, light, cover and enemies. Between them lie passages put together from building blocks: hold the ring until a bridge comes down, start two relays, blow a rockfall, break an ambush, or outrun the Zone itself.

**Held ground can be lost.** A beacon keeps each zone you take. Now and then the Zone drops something on one behind you. Go back and save it, or let it go.

**Everything falls from the sky.** Enemies come in pods, supplies and companions under parachutes, your own turrets and walls slam down where you point. A red mark is theirs, a teal mark is yours.

**Five new enemies.** The Warden walks behind a shield, so get around it. The Bloater bursts. The Harrier flies over walls and dives. The Lancer aims a line at you before it fires. The Howler drives the others into a rage.

**Both views, any time.** Press C to go from the tilted camera into the Captain's eyes and back.

![A fight through the Captain's eyes](shots/first-person.jpg)

**Easy to read.** Whatever is alive has a bright edge, red for them and teal for you, and the dead go dark. The interface says little: a thin line at the top shows the strip, where you are and what is falling. Rings around turrets show how long a boost lasts, and spent pods sink out of the way.

![A crowded fight in the nest](shots/nest.jpg)

**The Captain** now wears emperor penguin combat armour.

![The Captain](shots/captain.jpg)

## What changed

**Look and sound.** Everything is real 3D seen from a tilted camera: sculpted creatures with fur and wounds, wet concrete with reflections, floodlights, a torch at night, gore that stays on the ground. No image or sound files are used. Models, textures, effects and music are all generated from code.

**Physics and light.** The fog, smoke and blood are a fluid simulation running on the graphics card: bodies leave wakes, bullets cut tunnels, blasts punch holes, and blood runs with the rain into the puddles. Everything that dies falls with real weight, loses limbs where it was hit, piles up and can be thrown again by the next explosion. The torch, muzzle flashes and explosions cast moving shadows through the fog.

**One take.** The camera swoops from the menu into the fight, bosses get an entrance from an angle where you can see them, the last kill slows down, and it pulls away when you fall. Press any key to hurry an entrance along, or turn off Cinematic camera in Settings. It starts turned off if your system asks for reduced motion.

**Fixed from the first game**

- The Damage and Reload skills now do something.
- Spitters can hurt you, and knockback pushes enemies away from you.
- The Necromancer summons, shoots and regenerates. The Titan has an earthquake you can see coming.
- Ice, time slow and turret boost wear off. Ammo resets when you restart.
- The Dolphin heals and revives when no enemies are near.
- Rapid hits no longer freeze bosses in place.
- Grenades explode at the cursor and count toward combos.

**Rebalanced**

- The dash goes where you are moving and briefly protects you.
- A weapon drops at the start of each wave through wave 9. In the first game most runs never found one.
- Bosses drop a weapon and a skill point, and every third wave gives a skill point. Skills and achievements are saved between runs.
- At most eight turrets. Brutes hunt them. Barricades stop enemy fire, and structures cannot be stacked on one spot.
- Bosses keep coming every five waves after wave 15.
- Critical hits, mine pickups, emergency ammo when you run dry, and lightning that hurts enemies too.

## Develop

```bash
npm install
npm run dev
```

```bash
npm test
npm run build
```

- `src/sim` holds the rules. It has no graphics code and runs in Node, which is how the tests play it.
- `src/render` draws whatever the rules say, using Three.js.
- `src/ui` is the interface, `src/audio` the synthesiser.
- `npm run balance` lets a bot play many runs and prints how far it gets.
- Add `?debug` to the address for a `__rz` console object.

`npm run build` writes the whole game into one file, `dist/index.html`, which also runs straight from disk. The playable page is that file on the `gh-pages` branch.

The Settings menu has four quality levels. The game also lowers its resolution by itself if frames run long.

MIT licence. Created by Fabio Votta.
