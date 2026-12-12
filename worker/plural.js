// A word and its plural share one icon. These guess the other form of a word, so the store can be checked for it
// before the AI is asked. They only ever lead to a look-up: a wrong guess finds nothing and costs nothing.
const WORD = /^[a-z]{2,24}$/;
const IRREGULAR = {
  mice: "mouse", geese: "goose", feet: "foot", teeth: "tooth", men: "man", women: "woman", children: "child",
  people: "person", oxen: "ox", dice: "die", lice: "louse", cacti: "cactus", fungi: "fungus", octopi: "octopus",
  wolves: "wolf", knives: "knife", leaves: "leaf", lives: "life", wives: "wife", elves: "elf", shelves: "shelf",
  loaves: "loaf", calves: "calf", halves: "half", hooves: "hoof", scarves: "scarf", thieves: "thief"
};
// words that end in s without being the plural of the word you get by taking it off
const NOT_PLURAL = new Set(["news", "lens", "bus", "gas", "atlas", "canvas", "bias", "alias", "chaos", "cosmos", "mars",
  "texas", "kansas", "species", "series", "christmas", "always", "yes", "this", "his", "its", "was", "has", "does",
  "plus", "minus", "thus", "pants", "jeans", "scissors", "glasses", "physics", "maths", "chess"]);

// The words this one might be the plural of, likeliest first. Empty for a word that doesn't look plural.
export function singulars(word) {
  const out = [];
  if (IRREGULAR[word]) out.push(IRREGULAR[word]);
  if (word.endsWith("s") && !/(ss|us|is)$/.test(word) && !NOT_PLURAL.has(word)) {
    if (word.endsWith("ies") && word.length > 4) out.push(word.slice(0, -3) + "y");       // ponies -> pony
    if (/(ch|sh|x|z|o|s)es$/.test(word) && word.length > 4) out.push(word.slice(0, -2));  // foxes -> fox, buses -> bus
    out.push(word.slice(0, -1));                                                          // snakes -> snake, horses -> horse
  }
  return [...new Set(out)].filter((w) => WORD.test(w) && w !== word);
}
// The words that might be this one's plural.
export function plurals(word) {
  const out = [word + "s", word + "es"];
  if (/[^aeiou]y$/.test(word)) out.push(word.slice(0, -1) + "ies");
  if (/fe?$/.test(word)) out.push(word.replace(/fe?$/, "ves"));
  for (const p in IRREGULAR) if (IRREGULAR[p] === word) out.push(p);
  return [...new Set(out)].filter((w) => WORD.test(w) && w !== word);
}
// The singular the AI gave for a word, if it's believable: one word of letters that starts the same way and is
// about the same length (mice/mouse, children/child). Anything else, and the word stands as its own singular.
export function singularFrom(given, word) {
  const s = String(given || "").toLowerCase().trim();
  if (!WORD.test(s) || s[0] !== word[0] || Math.abs(s.length - word.length) > 4) return word;
  return s;
}
