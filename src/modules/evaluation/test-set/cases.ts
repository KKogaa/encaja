import type {
  Currency,
  Needs,
  Priority,
  PurchaseNeeds,
} from "@/modules/needs/schema";

/**
 * Invented requests. `needs`, `best` and `breaks` were written by reading each
 * request and its listings, never copied from what the app returns. Change one
 * only when that reading was wrong, not to make a run pass.
 */
export type TestCase = {
  id: string;
  about: string;
  request: string;
  followUp?: { question: string; answer: string };
  needs: Needs;
  listings: string[];
  best: string | null;
  breaks: string[];
};

/** Fixed and invented, so converted costs never change between runs. */
export const rate = { date: "2026-01-15", solesPerDollar: 3.5 };

function budget(
  maxMonthly: number,
  currency: Currency = "PEN",
  priority: Priority = "must",
): Needs["budget"] {
  return { maxMonthly, currency, priority };
}
function districts(...slugs: string[]): Needs["districts"] {
  return { slugs, priority: "must" };
}
function atLeast(min: number, priority: Priority = "must") {
  return { min, priority };
}
const must = { priority: "must" } as const;

export const cases: TestCase[] = [
  {
    id: "C01",
    about: "plain request",
    request:
      "Busco depa de 2 dormitorios en Lince, máximo S/ 2,500 con todo incluido.",
    needs: {
      budget: budget(2500),
      districts: districts("lince"),
      bedrooms: atLeast(2),
    },
    listings: ["L01", "L02", "L03", "L04", "L05", "L26", "L23", "L31"],
    best: "L26",
    breaks: ["L02", "L04", "L05", "L23"],
  },
  {
    id: "C02",
    about: "nice-to-have area",
    request:
      "2 cuartos en Lince, hasta 2300 soles. Sería bueno que tenga al menos 65 m2.",
    needs: {
      budget: budget(2300),
      districts: districts("lince"),
      bedrooms: atLeast(2),
      areaM2: atLeast(65, "nice"),
    },
    listings: ["L02", "L03", "L01", "L04", "L26", "L06", "L31"],
    best: "L01",
    breaks: ["L02", "L04", "L06"],
  },
  {
    id: "C03",
    about: "two districts",
    request:
      "Necesito 3 dormitorios en Jesús María o Lince, presupuesto máximo S/ 3,300.",
    needs: {
      budget: budget(3300),
      districts: districts("jesus-maria", "lince"),
      bedrooms: atLeast(3),
    },
    listings: ["L01", "L08", "L07", "L05", "L04", "L21", "L34", "L35"],
    best: "L05",
    breaks: ["L01", "L07", "L04", "L21"],
  },
  {
    id: "C04",
    about: "mixed currencies and missing currency",
    request:
      "Alquiler en Jesús María, máximo 2,400 soles incluyendo mantenimiento, 2 dormitorios.",
    needs: {
      budget: budget(2400),
      districts: districts("jesus-maria"),
      bedrooms: atLeast(2),
    },
    listings: ["L27", "L08", "L07", "L09", "L10", "L12"],
    best: "L12",
    breaks: ["L08", "L10"],
  },
  {
    id: "C05",
    about: "budget in dollars against soles listings",
    request:
      "Depa de 2 dormitorios en Jesús María por no más de US$ 650 al mes.",
    needs: {
      budget: budget(650, "USD"),
      districts: districts("jesus-maria"),
      bedrooms: atLeast(2),
    },
    listings: ["L07", "L09", "L12", "L27", "L08", "L36", "L37"],
    best: "L12",
    breaks: ["L07", "L09", "L08"],
  },
  {
    id: "C06",
    about: "a listing with no price",
    request: "Miraflores, 2 dormitorios, hasta 3,600 soles todo incluido.",
    needs: {
      budget: budget(3600),
      districts: districts("miraflores"),
      bedrooms: atLeast(2),
    },
    listings: ["L19", "L17", "L14", "L13", "L15", "L18"],
    best: "L18",
    breaks: ["L17", "L15"],
  },
  {
    id: "C07",
    about: "dollar budget with a minimum area",
    request:
      "Busco en Miraflores con 2 cuartos y mínimo 75 m2; presupuesto US$ 1,100.",
    needs: {
      budget: budget(1100, "USD"),
      districts: districts("miraflores"),
      bedrooms: atLeast(2),
      areaM2: atLeast(75),
    },
    listings: ["L14", "L18", "L19", "L13", "L17", "L20", "L40"],
    best: "L13",
    breaks: ["L14", "L17", "L20"],
  },
  {
    id: "C08",
    about: "furnished is required",
    request: "1 dormitorio amoblado en Miraflores, hasta S/ 2,600.",
    needs: {
      budget: budget(2600),
      districts: districts("miraflores"),
      bedrooms: atLeast(1),
      furnished: must,
    },
    listings: ["L16", "L15", "L30", "L24", "L22", "L41", "L42", "L43", "L55"],
    best: "L15",
    breaks: ["L16", "L30", "L24", "L22"],
  },
  {
    id: "C09",
    about: "pets are required",
    request:
      "Tengo un perro, así que tienen que aceptar mascotas. 1 dormitorio o más en Jesús María, máximo 2,500 soles.",
    needs: {
      budget: budget(2500),
      districts: districts("jesus-maria"),
      bedrooms: atLeast(1),
      petsAllowed: must,
    },
    listings: ["L12", "L09", "L07", "L10", "L04", "L36", "L56"],
    best: "L10",
    breaks: ["L12", "L04"],
  },
  {
    id: "C10",
    about: "parking is required",
    request:
      "Depa en San Isidro con cochera obligatoria, 2 dormitorios, hasta S/ 4,000.",
    needs: {
      budget: budget(4000),
      districts: districts("san-isidro"),
      bedrooms: atLeast(2),
      parking: must,
    },
    listings: ["L25", "L20", "L21", "L22", "L23", "L48", "L49", "L50", "L57"],
    best: "L50",
    breaks: ["L25", "L21", "L22", "L23"],
  },
  {
    id: "C11",
    about: "balcony is required",
    request:
      "Quiero 2 cuartos en Lince hasta 2200, el balcón es indispensable.",
    needs: {
      budget: budget(2200),
      districts: districts("lince"),
      bedrooms: atLeast(2),
      balcony: must,
    },
    listings: ["L26", "L01", "L03", "L02", "L04", "L31", "L32"],
    best: "L01",
    breaks: ["L26", "L02", "L04"],
  },
  {
    id: "C12",
    about: "large home in dollars",
    request: "San Isidro o Miraflores, 3 dormitorios, hasta US$ 1,500.",
    needs: {
      budget: budget(1500, "USD"),
      districts: districts("san-isidro", "miraflores"),
      bedrooms: atLeast(3),
    },
    listings: ["L17", "L14", "L20", "L21", "L08", "L51", "L52", "L53"],
    best: "L21",
    breaks: ["L17", "L14", "L20", "L08"],
  },
  {
    id: "C13",
    about: "missing maintenance",
    request:
      "Máximo 2,150 soles contando mantenimiento, 2 dormitorios en Lince.",
    needs: {
      budget: budget(2150),
      districts: districts("lince"),
      bedrooms: atLeast(2),
    },
    listings: ["L01", "L03", "L28", "L26", "L04", "L31"],
    best: "L26",
    breaks: ["L01", "L04"],
  },
  {
    id: "C14",
    about: "missing maintenance next to a full price",
    request: "Jesús María, 1 dormitorio, tope S/ 1,600 al mes.",
    needs: {
      budget: budget(1600),
      districts: districts("jesus-maria"),
      bedrooms: atLeast(1),
    },
    listings: ["L10", "L12", "L29", "L07", "L04", "L38", "L54"],
    best: "L29",
    breaks: ["L12", "L07", "L04"],
  },
  {
    id: "C15",
    about: "mixed currencies across two districts",
    request:
      "Mi presupuesto es de 500 dólares, busco 1 dormitorio en Jesús María o Lince.",
    needs: {
      budget: budget(500, "USD"),
      districts: districts("jesus-maria", "lince"),
      bedrooms: atLeast(1),
    },
    listings: ["L29", "L12", "L10", "L06", "L04", "L38"],
    best: "L04",
    breaks: ["L12", "L06"],
  },
  {
    id: "C16",
    about: "area instead of bedrooms",
    request:
      "Algo chico en Miraflores, de 25 m2 para arriba, hasta 1,800 soles.",
    needs: {
      budget: budget(1800),
      districts: districts("miraflores"),
      areaM2: atLeast(25),
    },
    listings: ["L15", "L16", "L30", "L06", "L19", "L44", "L45"],
    best: "L30",
    breaks: ["L15", "L16", "L06"],
  },
  {
    id: "C17",
    about: "contradictory budget",
    request: "Quiero 2 cuartos en Lince. Máximo 2000 soles. Máximo 2500 soles.",
    followUp: {
      question: "¿Cuál es tu presupuesto máximo: S/ 2,000 o S/ 2,500?",
      answer: "El máximo es 2500.",
    },
    needs: {
      budget: budget(2500),
      districts: districts("lince"),
      bedrooms: atLeast(2),
    },
    listings: ["L02", "L01", "L05", "L04", "L26", "L31", "L32"],
    best: "L26",
    breaks: ["L02", "L05", "L04"],
  },
  {
    id: "C18",
    about: "contradictory bedrooms",
    request:
      "Necesito 1 dormitorio en Miraflores, somos tres y cada uno quiere su cuarto. Hasta 3,500 soles.",
    followUp: {
      question: "¿Cuántos dormitorios necesitas como mínimo?",
      answer: "Al menos 2, dos pueden compartir.",
    },
    needs: {
      budget: budget(3500),
      districts: districts("miraflores"),
      bedrooms: atLeast(2),
    },
    listings: ["L16", "L17", "L14", "L18", "L13", "L46"],
    best: "L18",
    breaks: ["L16", "L17"],
  },
  {
    id: "C19",
    about: "a listing that contradicts itself on bedrooms",
    request: "2 dormitorios en Jesús María hasta 2,500 soles.",
    needs: {
      budget: budget(2500),
      districts: districts("jesus-maria"),
      bedrooms: atLeast(2),
    },
    listings: ["L11", "L08", "L07", "L10", "L12", "L36"],
    best: "L12",
    breaks: ["L08", "L10"],
  },
  {
    id: "C20",
    about: "a listing that contradicts itself on price",
    request: "Lince, 2 cuartos, no más de S/ 2,400 en total.",
    needs: {
      budget: budget(2400),
      districts: districts("lince"),
      bedrooms: atLeast(2),
    },
    listings: ["L28", "L02", "L01", "L26", "L04", "L31"],
    best: "L26",
    breaks: ["L02", "L04"],
  },
  {
    id: "C21",
    about: "no match: budget",
    request: "Miraflores, 3 dormitorios, máximo 3,000 soles.",
    needs: {
      budget: budget(3000),
      districts: districts("miraflores"),
      bedrooms: atLeast(3),
    },
    listings: ["L17", "L14", "L18", "L13", "L15"],
    best: null,
    breaks: ["L17", "L14", "L18", "L13", "L15"],
  },
  {
    id: "C22",
    about: "no match: district and price",
    request: "Busco en San Isidro 2 dormitorios hasta 2,000 soles.",
    needs: {
      budget: budget(2000),
      districts: districts("san-isidro"),
      bedrooms: atLeast(2),
    },
    listings: ["L20", "L25", "L22", "L23", "L07"],
    best: null,
    breaks: ["L20", "L25", "L22", "L23", "L07"],
  },
  {
    id: "C23",
    about: "no match: area",
    request: "Lince, mínimo 120 m2, hasta 3,000 soles.",
    needs: {
      budget: budget(3000),
      districts: districts("lince"),
      areaM2: atLeast(120),
    },
    listings: ["L05", "L02", "L01", "L26", "L06"],
    best: null,
    breaks: ["L05", "L02", "L01", "L26", "L06"],
  },
  {
    id: "C24",
    about: "no match: dollar budget",
    request: "Jesús María, 3 dormitorios, hasta US$ 700.",
    needs: {
      budget: budget(700, "USD"),
      districts: districts("jesus-maria"),
      bedrooms: atLeast(3),
    },
    listings: ["L08", "L07", "L12", "L09", "L21"],
    best: null,
    breaks: ["L08", "L07", "L12", "L09", "L21"],
  },
  {
    id: "C25",
    about: "no match: the only affordable home has no balcony",
    request: "Lince, 2 dormitorios, hasta 2,100 soles, con balcón sí o sí.",
    needs: {
      budget: budget(2100),
      districts: districts("lince"),
      bedrooms: atLeast(2),
      balcony: must,
    },
    listings: ["L26", "L01", "L02", "L04", "L05"],
    best: null,
    breaks: ["L26", "L01", "L02", "L04", "L05"],
  },
  {
    id: "C26",
    about: "preferred area across two districts",
    request:
      "2 dormitorios en Miraflores o San Isidro, hasta 4,000 soles. De preferencia que tenga al menos 80 m2.",
    needs: {
      budget: budget(4000),
      districts: districts("miraflores", "san-isidro"),
      bedrooms: atLeast(2),
      areaM2: atLeast(80, "nice"),
    },
    listings: ["L14", "L18", "L20", "L13", "L17"],
    best: "L13",
    breaks: ["L17"],
  },
  {
    id: "C27",
    about: "flexible budget",
    request:
      "Depa de 3 dormitorios en San Isidro o Jesús María; ojalá no pase de 3,000 soles, pero puedo estirarme.",
    needs: {
      budget: budget(3000, "PEN", "nice"),
      districts: districts("san-isidro", "jesus-maria"),
      bedrooms: atLeast(3),
    },
    listings: ["L21", "L07", "L22", "L05", "L08", "L35", "L51"],
    best: "L08",
    breaks: ["L07", "L22", "L05"],
  },
  {
    id: "C28",
    about: "many homes fit",
    request:
      "Jesús María o Lince, 2 dormitorios, hasta 2,500; ojalá 70 m2 o más.",
    needs: {
      budget: budget(2500),
      districts: districts("jesus-maria", "lince"),
      bedrooms: atLeast(2),
      areaM2: atLeast(70, "nice"),
    },
    listings: ["L01", "L09", "L12", "L26", "L08", "L07"],
    best: "L07",
    breaks: ["L08"],
  },
  {
    id: "C29",
    about: "bedrooms and area in one district",
    request:
      "1 o más dormitorios en Miraflores, hasta 2,600 soles, mínimo 45 m2.",
    needs: {
      budget: budget(2600),
      districts: districts("miraflores"),
      bedrooms: atLeast(1),
      areaM2: atLeast(45),
    },
    listings: ["L30", "L18", "L22", "L15", "L16", "L42", "L47"],
    best: "L16",
    breaks: ["L30", "L18", "L22"],
  },
  {
    id: "C30",
    about: "a price with no currency",
    request: "Jesús María, 2 dormitorios, máximo S/ 2,300.",
    needs: {
      budget: budget(2300),
      districts: districts("jesus-maria"),
      bedrooms: atLeast(2),
    },
    listings: ["L27", "L09", "L07", "L08", "L12"],
    best: "L12",
    breaks: ["L08"],
  },
  {
    id: "C31",
    about: "a room search in San Isidro",
    request:
      "Quiero encontrar un depa de roomates en San Isidro, máximo S/ 1,200.",
    needs: {
      budget: budget(1200),
      districts: districts("san-isidro"),
      homeKind: "room",
    },
    listings: ["L58", "L59", "L60", "L61", "L62"],
    best: "L60",
    breaks: ["L62"],
  },
  {
    id: "C32",
    about: "a room search with a cheaper whole home",
    request: "Busco una habitación en San Isidro, hasta S/ 1,200.",
    needs: {
      budget: budget(1200),
      districts: districts("san-isidro"),
      homeKind: "room",
    },
    listings: ["L63", "L58", "L59", "L60", "L61", "L62"],
    best: "L60",
    breaks: ["L62", "L63"],
  },
  {
    id: "C33",
    about: "either a whole home or a room",
    request: "Depa o cuarto en San Isidro o Lince, hasta S/ 2,000.",
    needs: {
      budget: budget(2000),
      districts: districts("san-isidro", "lince"),
      homeKind: "either",
    },
    listings: ["L58", "L61", "L63", "L64", "L65"],
    best: "L63",
    breaks: [],
  },
  {
    id: "C34",
    about: "depa de 2 cuartos means bedrooms, not a room",
    request: "Busco un depa de 2 cuartos en Lince, hasta S/ 2,500.",
    needs: {
      budget: budget(2500),
      districts: districts("lince"),
      bedrooms: atLeast(2),
    },
    listings: ["L01", "L02", "L03", "L26", "L31", "L64"],
    best: "L26",
    breaks: ["L02", "L64"],
  },
  {
    id: "C35",
    about: "an unclear shared home",
    request: "Quiero compartir depa en San Isidro, máximo S/ 1,200.",
    needs: {
      budget: budget(1200),
      districts: districts("san-isidro"),
      homeKind: "room",
    },
    listings: ["L61", "L58", "L59", "L62", "L60"],
    best: "L60",
    breaks: ["L62"],
  },
  {
    id: "C36",
    about: "furnished with a fridge and a washing machine",
    request:
      "Busco depa amoblado en Lince, con refrigeradora y lavadora, hasta S/ 2,500.",
    needs: {
      budget: budget(2500),
      districts: districts("lince"),
      furnished: must,
      fridge: must,
      washingMachine: must,
    },
    listings: ["L69", "L70", "L71", "L68", "L67", "L66"],
    best: "L66",
    breaks: ["L69", "L71"],
  },
  {
    id: "C37",
    about: "a wished washing machine, and equipment that no field holds",
    request:
      "Depa en Lince, máximo S/ 2,500, ojalá con lavadora. También quiero línea blanca y lavandería en el edificio.",
    needs: {
      budget: budget(2500),
      districts: districts("lince"),
      washingMachine: { priority: "nice" },
    },
    listings: ["L67", "L68", "L69", "L70", "L71", "L66"],
    best: "L66",
    breaks: [],
  },
  {
    id: "C38",
    about: "furnished alone asks for no appliance",
    request: "Depa amoblado en Lince, hasta S/ 2,500.",
    needs: {
      budget: budget(2500),
      districts: districts("lince"),
      furnished: must,
    },
    listings: ["L66", "L67", "L68", "L69", "L70", "L71"],
    best: "L71",
    breaks: [],
  },
];

/** Requests to buy. Only their reading is checked: no home for sale is ranked. */
export type PurchaseCase = Pick<
  TestCase,
  "id" | "about" | "request" | "followUp"
> & { needs: PurchaseNeeds };

function total(
  maxTotal: number,
  currency: Currency = "USD",
): PurchaseNeeds["budget"] {
  return { maxTotal, currency, priority: "must" };
}

export const purchaseCases: PurchaseCase[] = [
  {
    id: "P01",
    about: "buy with a total in dollars",
    request: "Quiero comprar un depa en Surco hasta 150 mil dólares.",
    needs: {
      operation: "buy",
      budget: total(150000),
      districts: districts("santiago-de-surco"),
    },
  },
  {
    id: "P02",
    about: "for sale, soles, a nice-to-have",
    request:
      "Busco un departamento en venta de 3 dormitorios en Miraflores, máximo S/ 600,000, ojalá con cochera.",
    needs: {
      operation: "buy",
      budget: total(600000, "PEN"),
      districts: districts("miraflores"),
      bedrooms: atLeast(3),
      parking: { priority: "nice" },
    },
  },
  {
    id: "P03",
    about: "buy with pets",
    request:
      "Quiero comprar en Lince un depa que acepte mascotas, hasta US$ 95,000.",
    needs: {
      operation: "buy",
      budget: total(95000),
      districts: districts("lince"),
      petsAllowed: must,
    },
  },
];
