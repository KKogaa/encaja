export const placesConfig = {
  metersPerDegree: 111_195,
  typos: [
    { fromLetters: 10, edits: 2 },
    { fromLetters: 6, edits: 1 },
  ],
  nameTypes: [
    { kind: "street", words: ["avenida", "av", "ave", "avda"] },
    { kind: "street", words: ["jiron", "jr"] },
    { kind: "street", words: ["calle", "ca"] },
    { kind: "street", words: ["pasaje", "psje", "pje"] },
    { kind: "station", words: ["estacion"] },
  ],
};
