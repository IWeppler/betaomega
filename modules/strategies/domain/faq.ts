// The frequent questions of a strategy site (its page is `faqPath`). Pure content: the page draws it, and the severity answer takes its words
// and marks from `severityInfo`, so it can never disagree with the cards. Written in the site's voice; the owner reviews the wording.

import { severities, type Severity } from "./strategy.ts";

export type FaqEntry = { id: string; question: string; answer: string[] };

export const faq: FaqEntry[] = [
  {
    id: "enemigos",
    question: "¿Qué son los enemigos estratégicos?",
    answer: [
      "Son estrategias que se repiten: maneras de actuar que llevan a hacer las cosas mal, aunque parezcan normales o hasta razonables.",
      "Cada enemigo tiene un nombre, una descripción de cómo actúa y ejemplos de la vida diaria. No hace falta saber su nombre: con solo leer la descripción te vas a dar cuenta.",
      "Cada uno trae su solución: una para cuando el enemigo es tuyo y otra para cuando lo ves en otra persona.",
    ],
  },
  {
    id: "dificultad",
    question: "¿Qué es leve, grave y extremo?",
    answer: [
      "Es la dificultad de cada enemigo. La vas a ver en cada tarjeta, con una, dos o tres marcas, y podés filtrar la lista por ella.",
    ],
  },
];

/** What each level means, in the order of the scale. Shown under the severity answer, each with its own badge. */
export const severityMeanings: Record<Severity, string> = {
  leve: "Se reconoce fácil y se deja con poco esfuerzo, apenas lo ves.",
  grave: "Está más arraigado: cuesta verlo en uno mismo y dejarlo pide constancia.",
  extremo: "El más difícil: suele pasar desapercibido y hace daño a uno mismo y a quienes lo rodean.",
};

export const severityScale = severities.map(severity => ({ severity, meaning: severityMeanings[severity] }));
