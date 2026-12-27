import { nothingStated } from "@/modules/listings/correct-facts";
import type { Facts, Money } from "@/modules/listings/schema";
import type { Feature } from "@/modules/needs/labels";

/**
 * Invented listings; none is copied from a portal or describes a real home.
 * `facts` is what a person reads in the text, written by hand: null is not stated
 * or contradictory. It is never taken from what the app returns.
 */
export type TestListing = { id: string; text: string; facts: Facts };

const pen = (amount: number): Money => ({ amount, currency: "PEN" });
const usd = (amount: number): Money => ({ amount, currency: "USD" });

function listing(
  id: string,
  text: string,
  [rent, maintenance, areaM2, bedrooms, district]: [
    Facts["rent"],
    Facts["maintenance"],
    Facts["areaM2"],
    Facts["bedrooms"],
    Facts["district"],
  ],
  features: Partial<Pick<Facts, Feature | "homeKind">> = {},
): TestListing {
  return {
    id,
    text,
    facts: {
      ...nothingStated,
      rent,
      maintenance,
      areaM2,
      bedrooms,
      district,
      ...features,
    },
  };
}

export const listings: TestListing[] = [
  listing(
    "L01",
    "Alquilo departamento en Lince, 2 dormitorios, 68 m2, con balcón. S/ 2,000 más S/ 200 de mantenimiento.",
    [pen(2000), pen(200), 68, 2, "Lince"],
    { balcony: true },
  ),
  listing(
    "L02",
    "Departamento en Lince de 75 m², 2 habitaciones. Alquiler S/ 2,600, mantenimiento incluido.",
    [pen(2600), "included", 75, 2, "Lince"],
  ),
  listing(
    "L03",
    "En Lince, depa de 2 cuartos a S/ 2,100 al mes. 60 metros cuadrados.",
    [pen(2100), null, 60, 2, "Lince"],
  ),
  listing(
    "L04",
    "Mini departamento en Lince, 1 dormitorio, 40 m2, S/ 1,400 con mantenimiento incluido.",
    [pen(1400), "included", 40, 1, "Lince"],
  ),
  listing(
    "L05",
    "Lince: flat de 3 dormitorios y 90 m2. Renta S/ 2,400 + mantenimiento S/ 450.",
    [pen(2400), pen(450), 90, 3, "Lince"],
  ),
  listing(
    "L06",
    "Monoambiente en Lince, 28 m², S/ 1,100 incluye mantenimiento.",
    [pen(1100), "included", 28, 0, "Lince"],
  ),
  listing(
    "L07",
    "Alquiler en Jesús María: 2 dormitorios, 70 m2, S/ 2,300 incluido mantenimiento. Cochera incluida.",
    [pen(2300), "included", 70, 2, "Jesús María"],
    { parking: true },
  ),
  listing(
    "L08",
    "Jesús María, departamento de 3 habitaciones, 95 m², S/ 2,900 y S/ 300 de mantenimiento.",
    [pen(2900), pen(300), 95, 3, "Jesús María"],
  ),
  listing(
    "L09",
    "Depa en Jesús María, 2 dorm., 65 m2. US$ 600 al mes más S/ 180 de mantenimiento.",
    [usd(600), pen(180), 65, 2, "Jesús María"],
  ),
  listing(
    "L10",
    "Jesús María, 1 dormitorio, 45 m2, S/ 1,500. Se aceptan mascotas.",
    [pen(1500), null, 45, 1, "Jesús María"],
    { petsAllowed: true },
  ),
  listing(
    "L11",
    "Jesús María: departamento de 2 dormitorios, 72 m2, S/ 2,200 más S/ 200 de mantenimiento. Cuenta con 3 amplios dormitorios.",
    [pen(2200), pen(200), 72, null, "Jesús María"],
  ),
  listing(
    "L12",
    "Departamento en Jesús María, 2 cuartos, 66 m2, S/ 2,000 más S/ 150 de mantenimiento. No se aceptan mascotas.",
    [pen(2000), pen(150), 66, 2, "Jesús María"],
    { petsAllowed: false },
  ),
  listing(
    "L13",
    "Miraflores, 2 dormitorios, 80 m2. US$ 900 mensuales, mantenimiento US$ 100.",
    [usd(900), usd(100), 80, 2, "Miraflores"],
  ),
  listing(
    "L14",
    "En Miraflores se alquila depa de 2 habitaciones y 70 m². S/ 3,000 más S/ 350 de mantenimiento.",
    [pen(3000), pen(350), 70, 2, "Miraflores"],
  ),
  listing(
    "L15",
    "Miraflores: 1 dormitorio amoblado, 48 m2, US$ 700, incluye mantenimiento.",
    [usd(700), "included", 48, 1, "Miraflores"],
    { furnished: true },
  ),
  listing(
    "L16",
    "Alquilo en Miraflores departamento de 1 dormitorio, 50 m2, sin amoblar. S/ 2,200 más S/ 250 de mantenimiento.",
    [pen(2200), pen(250), 50, 1, "Miraflores"],
    { furnished: false },
  ),
  listing(
    "L17",
    "Miraflores, 3 dormitorios, 130 m², US$ 1,600 al mes más mantenimiento de US$ 180.",
    [usd(1600), usd(180), 130, 3, "Miraflores"],
  ),
  listing(
    "L18",
    "Depa en Miraflores de 2 cuartos a S/ 2,800, mantenimiento incluido.",
    [pen(2800), "included", null, 2, "Miraflores"],
  ),
  listing(
    "L19",
    "Se alquila en Miraflores departamento de 2 dormitorios, 75 m2. Precio a tratar.",
    [null, null, 75, 2, "Miraflores"],
  ),
  listing(
    "L20",
    "San Isidro: 2 dormitorios, 85 m2, US$ 950 más S/ 400 de mantenimiento.",
    [usd(950), pen(400), 85, 2, "San Isidro"],
  ),
  listing(
    "L21",
    "Amplio departamento en San Isidro, 3 habitaciones, 120 m². US$ 1,400, mantenimiento incluido.",
    [usd(1400), "included", 120, 3, "San Isidro"],
  ),
  listing(
    "L22",
    "San Isidro, 1 dormitorio, 55 m2, S/ 2,700 y mantenimiento S/ 320.",
    [pen(2700), pen(320), 55, 1, "San Isidro"],
  ),
  listing(
    "L23",
    "Santiago de Surco: 2 dormitorios, 75 m2, S/ 2,000 incluye mantenimiento.",
    [pen(2000), "included", 75, 2, "Santiago de Surco"],
  ),
  listing(
    "L24",
    "Barranco, depa de 1 dormitorio, 42 m2, S/ 1,600 más S/ 100 de mantenimiento.",
    [pen(1600), pen(100), 42, 1, "Barranco"],
  ),
  listing(
    "L25",
    "San Isidro, 2 dormitorios, 78 m2, S/ 3,200 más S/ 380 de mantenimiento. No cuenta con cochera.",
    [pen(3200), pen(380), 78, 2, "San Isidro"],
    { parking: false },
  ),
  listing(
    "L26",
    "Departamento interior en Lince, sin balcón. 2 dormitorios, 64 m2, S/ 1,900 más S/ 180 de mantenimiento.",
    [pen(1900), pen(180), 64, 2, "Lince"],
    { balcony: false },
  ),
  listing(
    "L27",
    "Jesús María, 2 dormitorios, 60 m2. Alquiler 2000, mantenimiento incluido.",
    [{ amount: 2000, currency: null }, "included", 60, 2, "Jesús María"],
  ),
  listing(
    "L28",
    "Lince, 2 dormitorios, 62 m2. Alquiler S/ 1,800. Nota al final: la renta mensual es S/ 2,300.",
    [null, null, 62, 2, "Lince"],
  ),
  listing(
    "L29",
    "Jesús María, 1 dormitorio, 50 m2, US$ 450, mantenimiento incluido.",
    [usd(450), "included", 50, 1, "Jesús María"],
  ),
  listing(
    "L30",
    "Miraflores, monoambiente de 30 m2 a US$ 450, mantenimiento S/ 150.",
    [usd(450), pen(150), 30, 0, "Miraflores"],
  ),
  listing(
    "L31",
    "Lince, departamento de 2 dormitorios, 62 m2, S/ 2,120 con mantenimiento incluido.",
    [pen(2120), "included", 62, 2, "Lince"],
  ),
  listing(
    "L32",
    "Se alquila en Lince: 2 habitaciones, 58 m2. S/ 2,140, incluye mantenimiento.",
    [pen(2140), "included", 58, 2, "Lince"],
  ),
  listing(
    "L34",
    "Lince, 3 dormitorios, 88 m2, S/ 3,050 con mantenimiento incluido.",
    [pen(3050), "included", 88, 3, "Lince"],
  ),
  listing(
    "L35",
    "Jesús María: 3 dormitorios, 92 m2, S/ 3,250, incluye mantenimiento.",
    [pen(3250), "included", 92, 3, "Jesús María"],
  ),
  listing(
    "L36",
    "Jesús María, 2 dormitorios, 61 m2, S/ 2,200 incluido mantenimiento.",
    [pen(2200), "included", 61, 2, "Jesús María"],
  ),
  listing(
    "L37",
    "Depa en Jesús María de 2 cuartos y 59 m2, S/ 2,250 con todo mantenimiento incluido.",
    [pen(2250), "included", 59, 2, "Jesús María"],
  ),
  listing(
    "L38",
    "Jesús María, 1 dormitorio, 38 m2, S/ 1,590 incluido mantenimiento.",
    [pen(1590), "included", 38, 1, "Jesús María"],
  ),
  listing(
    "L40",
    "Miraflores, 2 dormitorios, 78 m2, S/ 3,700 con mantenimiento incluido.",
    [pen(3700), "included", 78, 2, "Miraflores"],
  ),
  listing(
    "L41",
    "Miraflores, 1 dormitorio, 42 m2, S/ 2,500 incluye mantenimiento.",
    [pen(2500), "included", 42, 1, "Miraflores"],
  ),
  listing(
    "L42",
    "En Miraflores, depa de 1 dormitorio y 46 m2 a S/ 2,300 al mes.",
    [pen(2300), null, 46, 1, "Miraflores"],
  ),
  listing(
    "L43",
    "Miraflores: 1 dormitorio amoblado, 40 m2, S/ 2,550 con mantenimiento incluido.",
    [pen(2550), "included", 40, 1, "Miraflores"],
    { furnished: true },
  ),
  listing(
    "L44",
    "Miraflores, monoambiente de 26 m2, S/ 1,790 incluye mantenimiento.",
    [pen(1790), "included", 26, 0, "Miraflores"],
  ),
  listing("L45", "Miraflores, 1 dormitorio, 35 m2. Alquiler S/ 1,600.", [
    pen(1600),
    null,
    35,
    1,
    "Miraflores",
  ]),
  listing(
    "L46",
    "Miraflores, 2 dormitorios, 65 m2, S/ 3,300, mantenimiento incluido.",
    [pen(3300), "included", 65, 2, "Miraflores"],
  ),
  listing(
    "L47",
    "Departamento en Miraflores: 1 dormitorio, 47 m2, S/ 2,550 incluido mantenimiento.",
    [pen(2550), "included", 47, 1, "Miraflores"],
  ),
  listing(
    "L48",
    "San Isidro, 2 dormitorios, 80 m2, S/ 3,900 con mantenimiento incluido.",
    [pen(3900), "included", 80, 2, "San Isidro"],
  ),
  listing(
    "L49",
    "San Isidro, departamento de 2 dormitorios y 72 m2, S/ 3,500 mensuales.",
    [pen(3500), null, 72, 2, "San Isidro"],
  ),
  listing(
    "L50",
    "San Isidro, 2 dormitorios, 75 m2, con cochera. S/ 3,950 incluido mantenimiento.",
    [pen(3950), "included", 75, 2, "San Isidro"],
    { parking: true },
  ),
  listing(
    "L51",
    "San Isidro, 3 dormitorios, 105 m2, S/ 5,200 con mantenimiento incluido.",
    [pen(5200), "included", 105, 3, "San Isidro"],
  ),
  listing(
    "L52",
    "Miraflores, 3 dormitorios, 100 m2, S/ 5,100 incluye mantenimiento.",
    [pen(5100), "included", 100, 3, "Miraflores"],
  ),
  listing("L53", "San Isidro, 3 habitaciones, 110 m2, S/ 4,800 al mes.", [
    pen(4800),
    null,
    110,
    3,
    "San Isidro",
  ]),
  listing(
    "L54",
    "Jesús María, 1 dormitorio, 36 m2, S/ 1,580 incluido mantenimiento.",
    [pen(1580), "included", 36, 1, "Jesús María"],
  ),
  listing(
    "L55",
    "Miraflores, 1 dormitorio semiamoblado, 46 m2, S/ 2,350 incluido mantenimiento.",
    [pen(2350), "included", 46, 1, "Miraflores"],
  ),
  listing(
    "L56",
    "Jesús María, 1 dormitorio, 42 m2, S/ 1,650 al mes. Mascotas: solo gatos.",
    [pen(1650), null, 42, 1, "Jesús María"],
  ),
  listing(
    "L57",
    "San Isidro, 2 dormitorios, 74 m2, S/ 3,600 incluye mantenimiento. Cochera opcional por S/ 200.",
    [pen(3600), "included", 74, 2, "San Isidro"],
  ),
  listing(
    "L58",
    "Alquilo habitación privada en San Isidro, S/ 950 con mantenimiento incluido.",
    [pen(950), "included", null, null, "San Isidro"],
    { homeKind: "private_room" },
  ),
  listing(
    "L59",
    "Habitación privada en San Isidro, S/ 1,100 al mes.",
    [pen(1100), null, null, null, "San Isidro"],
    { homeKind: "private_room" },
  ),
  listing(
    "L60",
    "Habitación compartida en San Isidro, S/ 650 con mantenimiento incluido.",
    [pen(650), "included", null, null, "San Isidro"],
    { homeKind: "shared_room" },
  ),
  listing(
    "L61",
    "Comparto depa en San Isidro, busco roomie. S/ 850 con mantenimiento incluido.",
    [pen(850), "included", null, null, "San Isidro"],
    { homeKind: "shared_unclear" },
  ),
  listing(
    "L62",
    "Habitación privada en San Isidro, S/ 1,500 con mantenimiento incluido.",
    [pen(1500), "included", null, null, "San Isidro"],
    { homeKind: "private_room" },
  ),
  listing(
    "L63",
    "Alquilo departamento entero de 1 dormitorio en San Isidro, S/ 800 incluye mantenimiento.",
    [pen(800), "included", 40, 1, "San Isidro"],
    { homeKind: "whole_home" },
  ),
  listing(
    "L64",
    "Habitación privada en Lince, S/ 1,000 con mantenimiento incluido.",
    [pen(1000), "included", null, null, "Lince"],
    { homeKind: "private_room" },
  ),
  listing(
    "L65",
    "Departamento entero en Lince, 2 dormitorios, 62 m2, S/ 1,900 incluye mantenimiento.",
    [pen(1900), "included", 62, 2, "Lince"],
    { homeKind: "whole_home" },
  ),
  listing(
    "L66",
    "Alquilo departamento amoblado en Lince, 2 dormitorios, 65 m2, con refrigeradora y lavadora. S/ 2,300 con mantenimiento incluido.",
    [pen(2300), "included", 65, 2, "Lince"],
    { furnished: true, fridge: true, washingMachine: true },
  ),
  listing(
    "L67",
    "Departamento amoblado en Lince, 2 dormitorios, 64 m2. S/ 2,200 con mantenimiento incluido.",
    [pen(2200), "included", 64, 2, "Lince"],
    { furnished: true },
  ),
  listing(
    "L68",
    "Departamento en Lince de 2 dormitorios y 63 m2. Incluye refrigeradora y tiene conexión para lavadora. S/ 2,000 con mantenimiento incluido.",
    [pen(2000), "included", 63, 2, "Lince"],
    { fridge: true },
  ),
  listing(
    "L69",
    "Departamento en Lince, 2 dormitorios, 62 m2. No incluye refrigeradora ni lavadora. S/ 1,950 con mantenimiento incluido.",
    [pen(1950), "included", 62, 2, "Lince"],
    { fridge: false, washingMachine: false },
  ),
  listing(
    "L70",
    "Departamento en Lince, 2 dormitorios, 66 m2, equipado con línea blanca y con lavandería en el edificio. S/ 2,100 con mantenimiento incluido.",
    [pen(2100), "included", 66, 2, "Lince"],
  ),
  listing(
    "L71",
    "Depa amoblado en Lince, 2 dormitorios, 61 m2, con refri pero sin lavadora. S/ 2,150 con mantenimiento incluido.",
    [pen(2150), "included", 61, 2, "Lince"],
    { furnished: true, fridge: true, washingMachine: false },
  ),
];
