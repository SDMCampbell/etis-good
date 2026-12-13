// The behaviour kit, as the AI sees it: every attack, idle and particle that assets/make-kit.js can play, with a
// line on what each looks like. The AI picks from these for each word; check.js keeps only names that are here.
// A name added to make-kit.js has to be added here too (and the other way round).
export const ATTACKS = {
  breath: "a cone of fire, frost, bubbles or smoke from its mouth (dragon, whale, kettle)",
  shoot: "fires straight shots, one after another (archer, cannon, squid, porcupine)",
  lob: "throws things in a high arc (monkey, snowman, catapult, chef)",
  beam: "a steady beam of light (lighthouse, robot, alien, laser, sun)",
  zap: "crackling lightning (storm cloud, eel, wizard, battery)",
  bite: "lunges and snaps (snake, shark, wolf, crocodile, scissors)",
  slash: "sweeping cuts with claw, blade or tail (cat, knight, bear, crab)",
  stomp: "jumps and lands hard, sending out a shockwave (elephant, frog, giant, boot, kangaroo)",
  charge: "rams it, head down (bull, rhino, goat, car, train)",
  peck: "quick pecks, taps or hammer blows that send chips flying (bird, hammer, woodpecker, pickaxe)",
  splash: "squirts or slings liquid in an arc (hose, elephant's trunk, paintbrush, fountain)",
  sing: "sings, roars or plays, as sound you can see (bird, lion, guitar, bell, singer)",
  sprinkle: "showers it from above: snow, seeds, glitter, rain (cloud, fairy, salt shaker, santa)",
  spin: "whirls on the spot, flinging things off (tornado, top, dancer, wheel, fan)",
  pulse: "sends out rings of force, magic, heat or sound (ghost, heart, speaker, jellyfish)",
  trail: "draws it in, leaving a glowing line wherever it goes (pen, snail, comet, spider, skater)",
  grow: "makes things sprout up around it (tree, flower, mushroom, gardener, seed)",
  shine: "glows, throwing out rays (star, lamp, gem, candle, coin)"
};
export const IDLES = {
  wander: "drifts about aimlessly",
  sleep: "settles on the ground and dozes; the pointer wakes it (dragon, cat, bear)",
  follow: "trots after the visitor's pointer (dog, duckling, fan)",
  flee: "keeps well away from the pointer (mouse, deer, rabbit)",
  circle: "wheels around the pointer (bird of prey, moth, planet, shark)",
  perch: "sits on top of pieces of the page (songbird, cat, gargoyle, owl)",
  patrol: "marches back and forth along the bottom (robot, soldier, crab, ant)",
  hover: "hangs in the air in a spot of its own (ghost, balloon, drone, hummingbird)",
  flock: "moves about together as one loose group (sheep, starling, bee)",
  dance: "lines up and dances on the spot (dancer, skeleton, penguin, note)",
  graze: "ambles along the ground, stopping to nibble (cow, horse, unicorn, dinosaur)",
  hide: "tucks itself at the side of the window and peeks in (ninja, spider, shy creature)",
  guard: "stands to attention in two files, one down each side (knight, nutcracker, statue, tree)",
  bounce: "crosses the window in straight lines, bouncing off its edges (ball, bubble, atom)",
  fall: "drifts down from the top, over and over (snowflake, leaf, raindrop, feather)",
  cruise: "glides across at its own height and comes round again (fish, car, cloud, ship, plane)",
  huddle: "gathers into a heap at the bottom (penguin, coin, puppy, rock)",
  stare: "stays where it is and turns to watch the pointer (owl, camera, sunflower, eye)",
  chase: "follows the one in front, nose to tail (train, elephant, duck, conga line)"
};
export const PARTICLES = ["flame", "ember", "spark", "star", "bubble", "smoke", "puff", "drop", "note", "heart", "leaf", "petal",
  "feather", "snow", "bolt", "ring", "dust", "shard", "zed", "coin", "bone", "slime", "pixel", "confetti", "streak"];

// The part of the AI's instructions that covers the kit.
export const KIT_PROMPT = `The figure also has behaviour, which you choose from a kit:

"attack" is what it does to build each piece of the page. One of:
${Object.entries(ATTACKS).map(([k, v]) => `- ${k}: ${v}`).join("\n")}

"idle" is what it does when there is nothing to build. One of:
${Object.entries(IDLES).map(([k, v]) => `- ${k}: ${v}`).join("\n")}

"particle" is what the attack is made of, one of: ${PARTICLES.join(", ")}. A dragon's breath is flame, a whale's is bubble, a bird sings note, a cat slashes spark, a snowman lobs snow.
"glow" is the particle's colour, as #rrggbb: bright, and right for the thing (orange for fire, pale blue for ice).
"emote" is a particle it gives off now and then while idle, or "none": smoke from a dragon, puff (steam) from a coffee cup, zed from something sleepy, heart from a puppy, note from a radio.
"from" is the point on your drawing the attack comes out of, as [x, y] on the 32 by 32 canvas: its mouth, beak, hand, barrel or tip. For something with no such point, use its middle.

Choose what the thing is known for. Prefer the fitting choice to the safe one: a dragon breathes flame and sleeps, a knight slashes and guards, a train charges and chases.`;
