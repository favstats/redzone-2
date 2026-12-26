// Game data. Numbers are carried over from the 2025 original unless a comment says otherwise.
// Distances are in "px" (the original's unit); the renderer maps 32px to 1 world unit.

export const ARENA = { w: 1600, h: 1040 };
export const PREP_TIME = 20;
export const waveLength = (wave) => 35 + wave * 3;

export const WEAPONS = [
  { id: 'pistol', name: 'Pistol', color: '#fff0d2', magSize: 12, reserve: 120, damage: 22, speed: 900, spread: 0.02, fireDelay: 0.18, auto: false, pellets: 1, reload: 1.2, tracer: 34, width: 2, pierce: 0, knock: 140, kick: 0.25 },
  { id: 'smg', name: 'SMG', color: '#a8d8ff', magSize: 30, reserve: 300, damage: 12, speed: 820, spread: 0.06, fireDelay: 0.07, auto: true, pellets: 1, reload: 1.6, tracer: 28, width: 2, pierce: 0, knock: 80, kick: 0.16 },
  { id: 'shotgun', name: 'Shotgun', color: '#ffcf8a', magSize: 6, reserve: 48, damage: 10, speed: 780, spread: 0.22, fireDelay: 0.7, auto: false, pellets: 8, reload: 2.2, tracer: 26, width: 2.6, pierce: 0, knock: 260, kick: 0.8 },
  { id: 'marksman', name: 'Marksman', color: '#ffb0cc', magSize: 10, reserve: 120, damage: 40, speed: 1050, spread: 0.01, fireDelay: 0.28, auto: false, pellets: 1, reload: 1.8, tracer: 46, width: 2.2, pierce: 1, knock: 180, kick: 0.42 },
  { id: 'lmg', name: 'LMG', color: '#d2f59c', magSize: 80, reserve: 320, damage: 16, speed: 820, spread: 0.09, fireDelay: 0.08, auto: true, pellets: 1, reload: 3.2, tracer: 32, width: 2.2, pierce: 0, knock: 120, kick: 0.24 },
  { id: 'sniper', name: 'Sniper', color: '#c9b8ff', magSize: 5, reserve: 40, damage: 120, speed: 1400, spread: 0.003, fireDelay: 0.9, auto: false, pellets: 1, reload: 2.6, tracer: 90, width: 3, pierce: 3, knock: 420, kick: 1 },
  { id: 'grenade', name: 'Grenade Launcher', short: 'Grenade', color: '#ff9a6a', magSize: 6, reserve: 30, damage: 80, speed: 400, spread: 0.05, fireDelay: 1.2, auto: false, pellets: 1, reload: 2.8, tracer: 15, width: 5, pierce: 0, knock: 300, splash: 120, splashFall: 0.5, grenade: true, kick: 0.8 },
  { id: 'flamer', name: 'Flamethrower', short: 'Flamer', color: '#ff7a33', magSize: 50, reserve: 200, damage: 8, speed: 300, spread: 0.15, fireDelay: 0.1, auto: true, pellets: 1, reload: 3.5, tracer: 12, width: 6, pierce: 2, knock: 60, flamethrower: true, burnDamage: 5, burnDuration: 2, kick: 0.05 },
];

export const TURRETS = [
  { name: 'Basic', cost: 1, fireDelay: 0.8, range: 200, damage: 25, speed: 850, color: '#6fd0ff', health: 100, knock: 80, life: 1.5 },
  { name: 'Heavy', cost: 2, fireDelay: 1.2, range: 180, damage: 45, speed: 700, color: '#ff8a50', health: 150, knock: 160, life: 1.5 },
  { name: 'Sniper', cost: 2, fireDelay: 1.8, range: 350, damage: 80, speed: 1200, color: '#c79bff', health: 80, knock: 120, life: 1.5, pierce: 2 },
  { name: 'Shotgun', cost: 2, fireDelay: 0.4, range: 150, damage: 9, speed: 600, color: '#ffc04a', health: 120, pellets: 5, knock: 60, life: 0.5 },
  { name: 'Flamethrower', cost: 3, fireDelay: 0.6, range: 120, damage: 35, speed: 400, color: '#ff6a3a', health: 90, burnDamage: 8, burnDuration: 3, knock: 40, life: 0.45, flamethrower: true, pierce: 2 },
];

export const SKILLS = [
  { id: 'health', name: 'Health', desc: '+20 HP per level' },
  { id: 'speed', name: 'Speed', desc: '+10% speed per level' },
  { id: 'damage', name: 'Damage', desc: '+15% weapon damage per level' },
  { id: 'reload', name: 'Reload', desc: '+20% reload speed per level' },
  { id: 'stamina', name: 'Stamina', desc: '+25 stamina per level' },
  { id: 'pickupRange', name: 'Pickup magnet', desc: '+50 pickup range per level' },
];

export const ACHIEVEMENTS = [
  { id: 'killer_100', name: 'Century Slayer', desc: 'Kill 100 enemies', test: (g) => g.kills >= 100 },
  { id: 'killer_500', name: 'Mass Murderer', desc: 'Kill 500 enemies', test: (g) => g.kills >= 500 },
  { id: 'killer_1000', name: 'Genocidal Maniac', desc: 'Kill 1000 enemies', test: (g) => g.kills >= 1000 },
  { id: 'wave_10', name: 'Survivor', desc: 'Reach wave 10', test: (g) => g.wave >= 10 },
  { id: 'wave_20', name: 'Veteran', desc: 'Reach wave 20', test: (g) => g.wave >= 20 },
  { id: 'wave_30', name: 'Legend', desc: 'Reach wave 30', test: (g) => g.wave >= 30 },
  { id: 'combo_50', name: 'Combo Master', desc: 'Achieve a 50-kill combo', test: (g) => g.maxCombo >= 50 },
  { id: 'combo_100', name: 'Combo God', desc: 'Achieve a 100-kill combo', test: (g) => g.maxCombo >= 100 },
  { id: 'score_10k', name: 'High Scorer', desc: 'Reach 10,000 points', test: (g) => g.score >= 10000 },
  { id: 'score_50k', name: 'Point Collector', desc: 'Reach 50,000 points', test: (g) => g.score >= 50000 },
];

export const PICKUP_COLORS = {
  med: '#3df09a', stam: '#58a8ff', ammo: '#ffc23d', weapon: '#ff8a5c', turret: '#6fd0ff',
  barricade: '#d99a5b', spike: '#8be04e', healingPlatform: '#4dffb0', mine: '#ffa53d',
};

export const DIRECTIONS = ['North', 'East', 'South', 'West'];

export const COMPANIONS = {
  dog: {
    name: 'Dog', color: '#c79a63', personality: 'loyal',
    arrival: ["*Woof* Master, I'm here!", '*Bark* Ready to protect!', '*Woof* Your faithful companion!', "*Bark* I'll guard you!", '*Woof* Loyal to the end!'],
    motivational: ["*Woof* I'll protect you!", '*Bark* Stay safe, master!', "*Woof* I'm watching your back!", '*Bark* Nothing will harm you!', "*Woof* I'm your shield!", "*Bark* I'll defend you!", "*Woof* You're safe with me!", "*Bark* I'll never leave you!"],
    comments: ["*Woof* I'll protect you, master!", "*Bark* I'm watching your back!", "*Woof* You're safe with me!", "*Bark* I'll defend you!"],
    mourn: ['*Woof* {n}, my loyal friend!', "*Bark* I'll protect them for you!", '*Woof* Your loyalty inspires us!', "*Bark* I'll guard them in your memory!"],
    distress: ['Whine', 'Yelp', 'Bark'],
  },
  wolf: {
    name: 'Wolf', color: '#8fa0ae', personality: 'aggressive',
    arrival: ['*Howl* Ready to hunt!', "*Growl* Let's track them down!", '*Bark* Wolf reporting!', '*Howl* The pack is here!', '*Growl* Time to hunt!'],
    motivational: ["*Growl* We're the pack!", '*Howl* Keep fighting!', '*Bark* Stay strong!', "*Growl* We're unstoppable!", '*Howl* The hunt continues!', "*Bark* We're winning!", '*Growl* Nothing stops the pack!', '*Howl* Victory is ours!'],
    comments: ['*Sniff* I smell victory!', '*Growl* The pack grows stronger!', '*Howl* We hunt as one!'],
    mourn: ['*Howl* {n}, no!', '*Growl* We will avenge you, {n}!', '*Bark* This is not over!', '*Howl* The pack mourns you!'],
    distress: ['Howl', 'Growl', 'Whine'],
  },
  eagle: {
    name: 'Eagle', color: '#a8713a', personality: 'precise',
    arrival: ['*Screech* Eyes in the sky!', '*Cry* I see everything!', '*Screech* Eagle ready!', '*Cry* From the heavens!', '*Screech* Soaring in!'],
    motivational: ["*Screech* We're soaring!", '*Cry* Stay sharp!', '*Screech* Keep it up!', '*Cry* I see victory!', "*Screech* We're flying high!", '*Cry* Precision wins!', '*Screech* The sky is ours!', "*Cry* We're unstoppable!"],
    comments: ['*Screech* I see them all!', '*Cry* The sky is clear!', '*Screech* My vision is perfect!'],
    mourn: ['*Screech* {n} has fallen!', '*Cry* We will honor your sacrifice!', '*Screech* The sky weeps for you!', '*Cry* Your spirit soars with us!'],
    distress: ['Screech', 'Cry', 'Cry'],
  },
  bear: {
    name: 'Bear', color: '#8a5a38', personality: 'steady',
    arrival: ['*Roar* Heavy support here!', '*Growl* Time to get serious!', '*Roar* Bear ready!', '*Growl* I am strength!', "*Roar* Let's crush them!"],
    motivational: ["*Roar* We're unstoppable!", '*Growl* Stay focused!', '*Roar* Keep fighting!', "*Growl* We're the strongest!", '*Roar* Nothing can stop us!', "*Growl* We're unbreakable!", "*Roar* We're crushing it!", "*Growl* We're the best!"],
    comments: ['*Growl* I am unbreakable!', '*Roar* My strength is unmatched!', '*Growl* Nothing can stop me!'],
    mourn: ['*Roar* NO! {n}!', '*Growl* We will crush them for you!', '*Roar* Your strength lives in us!', '*Growl* They will pay for this!'],
    distress: ['Roar', 'Roar', 'Roar'],
  },
  fennec: {
    name: 'Fennec', color: '#f0b878', personality: 'alert',
    arrival: ['*Yip* Big ears, big heart!', '*Bark* I can hear everything!', '*Yip* Fennec ready!', '*Bark* My ears are ready!', '*Yip* Cute and deadly!'],
    motivational: ['*Yip* My ears hear victory!', "*Bark* We're too cute to lose!", '*Yip* Big ears, big success!', '*Bark* I hear them coming!', "*Yip* We're adorable and deadly!", '*Bark* My ears never fail!', "*Yip* We're too cute for them!", '*Bark* Big ears, big wins!'],
    comments: ['*Yip* My ears are tingling!', '*Bark* I hear everything!', '*Yip* My big ears never lie!'],
    mourn: ["*Yip* {n}, don't leave us!", "*Bark* We'll make them pay!", '*Yip* Your memory gives us strength!', "*Bark* We'll fight harder for you!"],
    distress: ['Yip', 'Yelp', 'Yip'],
  },
  fox: {
    name: 'Fox', color: '#ee6a2c', personality: 'aggressive',
    arrival: ['*Yip* Quick and ready!', "*Bark* Let's move fast!", '*Yip* Fox here!', '*Bark* Time to be clever!', '*Yip* Ready to outsmart them!'],
    motivational: ["*Yip* We're too clever!", '*Bark* Stay quick!', "*Yip* We're fast!", '*Bark* Keep moving!', "*Yip* We're outsmarting them!", "*Bark* We're too smart!", "*Yip* We've got this!", "*Bark* We're the cleverest!"],
    comments: ["*Yip* I'm too clever for them!", "*Bark* They can't catch me!", '*Yip* My wits are sharp!'],
    mourn: ['*Yip* {n}, stay with us!', "*Bark* We'll outsmart them for you!", '*Yip* Your cunning inspires us!', "*Bark* We'll make them regret this!"],
    distress: ['Yip', 'Yelp', 'Yip'],
  },
  owl: {
    name: 'Owl', color: '#8c86b8', personality: 'precise',
    arrival: ['*Hoot* Wisdom and precision!', '*Hoot* I see in the dark!', '*Hoot* Owl ready!', '*Hoot* Knowledge is power!', '*Hoot* Wisdom guides us!'],
    motivational: ['*Hoot* We are wise!', '*Hoot* Stay sharp!', "*Hoot* We're watching!", '*Hoot* Knowledge wins!', "*Hoot* We're the wisest!", '*Hoot* Wisdom never fails!', '*Hoot* We see everything!', '*Hoot* We know the way!'],
    comments: ['*Hoot* My wisdom guides us!', '*Hoot* I see through deception!', '*Hoot* Knowledge is my weapon!'],
    mourn: ['*Hoot* {n}, rest in wisdom!', '*Hoot* We will remember your knowledge!', '*Hoot* Your wisdom guides us still!', "*Hoot* We'll fight with your insight!"],
    distress: ['Hoot', 'Hoot', 'Hoot'],
  },
  dolphin: {
    name: 'Dolphin', color: '#5fb0f0', personality: 'medic',
    arrival: ['*Splash* Medic reporting for duty!', '*Click* I bring healing from the depths!', '*Whistle* Your health is my priority!', '*Click* Medic dolphin ready!', "*Whistle* I'm here to heal!"],
    motivational: ["*Click* I'm here to keep you alive!", '*Whistle* No one dies on my watch!', '*Click* Healing is my calling!', "*Whistle* Stay strong, I've got you!", "*Click* We're all in this together!", "*Whistle* I'll patch you up!", '*Click* Your health comes first!', "*Whistle* I'm your guardian angel!"],
    comments: ['*Click* I sense injuries nearby!', '*Whistle* My healing instincts are strong!', "*Click* I'm here to help!"],
    mourn: ["*Click* {n}, I couldn't save you!", "*Whistle* I'll heal the others in your memory!", "*Click* Your sacrifice won't be in vain!", "*Whistle* I'll protect them for you!"],
    distress: ['Click', 'Whistle', 'Click'],
  },
};

export const SAY = {
  weapon: ["Let's try this!", 'This should work!', 'Time for this!', 'Perfect!'],
  turret: ['Turret ready!', 'Defense up!', 'This will help!', 'Perfect placement!'],
  barricade: ['Barricade up!', 'This will block them!', 'Defense ready!', 'Good cover!'],
  vines: ['Vines ready!', 'This will slow them!', 'Nature defense!', 'Green power!'],
  mine: ['Mine set!', 'Boom time!', 'Explosive defense!', 'Trap ready!'],
  platform: ['Healing zone active!', 'Safe haven created!', 'Rest area ready!', 'Healing field deployed!'],
  special: ['Special move!', 'Power up!', 'Ultimate!', 'Amazing!'],
  dash: ['Whoosh!', 'Fast!', 'Zoom!', 'Dash!'],
  reload: ['Reloading!', 'Fresh mag!', 'Loading up!', 'Reload time!', 'New ammo!'],
  combat: ['Take that!', 'Gotcha!', 'Nice shot!', 'Keep it up!', "We're winning!", 'Boom!', 'Perfect!', 'Excellent!', 'Amazing!', 'Fantastic!', "That's the way!", 'Keep going!', "We've got this!", 'Unstoppable!', 'Incredible!', 'Outstanding!', 'Brilliant!', 'Superb!', 'Magnificent!', 'Spectacular!'],
  distress: ['Help!', 'Under attack!', 'Need backup!'],
  allyDown: ['NO! {n} was killed!', '{n} has fallen...', 'We lost {n}!', '{n} is gone...', 'Farewell, {n}...'],
  dying: ['NOOO!', 'I failed...', 'Goodbye...', 'It hurts...', 'Why...'],
  platformHeal: ['*Purr* So healing!', '*Sigh* This feels good!', '*Relax* Much better!', '*Content* Ah, relief!'],
  beacon: ['Healing beacon!'],
  medicPlayer: ['*Click* Medic on the way!', "*Whistle* I'll patch you up!", '*Click* Healing touch!'],
  medic: ['Healing!', 'Medic!', 'Restored!', 'Fixed!'],
  thanks: ['Thanks!', 'Better!', 'Healed!', 'Thanks medic!'],
  allyMed: ['Healed!', 'Better!', 'Restored!', 'Thanks!'],
  protect: ['*Growl* Get away from my master!', "*Bark* I'll protect you!", '*Woof* Back off!', "*Growl* You won't touch my master!"],
  follow: ['*Woof* Right behind you!', "*Bark* I'm here, master!", '*Woof* Watching your back!', '*Bark* Ready to protect!'],
  retreat: ['Need backup!', 'Falling back!', 'Help!', 'Retreating!'],
  avoid: ['*Click* Staying safe!', '*Whistle* Avoiding danger!', '*Click* Medic staying back!'],
  revive: ['REVIVED!', 'BACK TO LIFE!', 'RESURRECTED!', 'RETURNED!'],
  revived: ["I'm back!", 'Thank you!', 'Alive again!', 'Reunited!'],
};

export const BOSSES = {
  boss: {
    name: 'Boss Zombie', r: 40, speed: 50, hp: 1200, dmg: 50, color: '#ff3b2f',
    intro: ['I WILL CRUSH YOU!', 'YOUR END IS NEAR!', 'PREPARE TO DIE!', 'I AM UNSTOPPABLE!', 'YOU CANNOT ESCAPE!'],
    hurt: ['ARRGH!', 'YOU DARE!', "I'LL KILL YOU!", 'PAIN ONLY MAKES ME STRONGER!', "IS THAT ALL YOU'VE GOT?"],
    death: ['NO... IMPOSSIBLE...', 'I... CANNOT... DIE...', 'YOU... WIN...', 'CURSE... YOU...', 'THE END... FOR ME...'],
  },
  necromancer: {
    name: 'Necromancer', r: 40, speed: 50, hp: 1500, dmg: 60, color: '#b04dff',
    intro: ['THE DEAD RISE FOR ME!', 'I COMMAND THE SHADOWS!', 'YOUR SOUL WILL BE MINE!', 'DARKNESS CONSUMES ALL!', 'I AM THE NECROMANCER!'],
    hurt: ['THE SHADOWS PROTECT ME!', 'YOUR ATTACKS ARE FUTILE!', 'I FEEL NO PAIN!', 'DARKNESS HEALS MY WOUNDS!', 'YOU MERELY SCRATCH ME!'],
    death: ['THE SHADOWS... FADE...', 'DARKNESS... LEAVES ME...', 'MY POWER... GONE...', 'I RETURN... TO THE VOID...', 'THE DEAD... NO LONGER... OBEY...'],
  },
  titan: {
    name: 'Titan', r: 50, speed: 30, hp: 2000, dmg: 80, color: '#ff8a1f',
    intro: ['I AM THE TITAN!', 'EARTH TREMBLES BEFORE ME!', 'YOUR PUNY WEAPONS MEAN NOTHING!', 'I WILL SMASH YOU TO DUST!', 'THE GROUND ITSELF FEARS ME!'],
    hurt: ['I AM UNBREAKABLE!', 'YOUR PUNY ATTACKS!', 'I LAUGH AT YOUR DAMAGE!', "ROCK DOESN'T FEEL PAIN!", 'YOU CANNOT HURT ME!'],
    death: ['THE MOUNTAIN... FALLS...', 'ROCK... CRUMBLES...', 'EARTH... SHAKES... NO MORE...', 'I AM... BROKEN...', 'THE TITAN... DIES...'],
  },
};

// The original briefing, one year on.
export const STORY = [
  'The year is 2048. A year ago, Captain Favnon Peng and the last defenders of Sector 7 held the line on the edge of the Red Zone: a wasteland overrun by mutated creatures and rogue AI constructs. The outpost still stands. The Zone has grown over its walls.',
  "Since the AI uprising of 2042, humanity's last strongholds are scattered across the globe. Sector 7 houses critical research data and the last known cure for the neural plague that's spreading through the remaining population. Its neural enhancement program gave you something else worth fighting for: AI-bonded animal companions, and they came back for you.",
  'Your mission: hold the perimeter at all costs, and push it outward, zone by zone. Hold a zone and a beacon comes down to keep it. The enemy waves are endless, and everything out there falls from the sky: red marks are theirs, teal marks are yours. Use every weapon, every strategy, every ally at your disposal. The fate of humanity depends on your survival.',
  "The Red Zone doesn't forgive. The Red Zone doesn't forget. The Red Zone is coming back for you.",
];
