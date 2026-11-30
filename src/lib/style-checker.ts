import { REGISTER_PROFILES, RegisterKey } from "./style-manual";

export interface StyleAlert {
  id: string;
  severity: "error" | "aviso" | "voz";
  rule: string;
  match: string;
  suggestion: string;
}

export interface StyleReport {
  words: number;
  paragraphs: number;
  sentences: number;
  avgWordsPerSentence: number;
  longSentencesCount: number;
  semicolonCount: number;
  targetRangeLabel: string;
  rhythmStatus: "en_rango" | "breve" | "amplio";
  alerts: StyleAlert[];
}

interface PatternRule {
  pattern: RegExp;
  severity: "error" | "aviso" | "voz";
  rule: string;
  suggestion: string;
}

const PATTERN_RULES: PatternRule[] = [
  {
    pattern: /\bcabe\s+(destacar|señalar)\b/gi,
    severity: "voz",
    rule: "Fórmula ajena a la voz (sección 3)",
    suggestion: "Suprime «cabe destacar/señalar» y enuncia directamente el hecho o la idea.",
  },
  {
    pattern: /\ben\s+rigor\b/gi,
    severity: "voz",
    rule: "Fórmula ajena a la voz (sección 3)",
    suggestion: "Evita «en rigor»; reformula con precisión directa.",
  },
  {
    pattern: /\ba\s+mi\s+juicio\b|\ben\s+mi\s+humilde\s+opinión\b/gi,
    severity: "voz",
    rule: "Primera persona no recomendada (sección 3)",
    suggestion: "Usa fórmulas sobrias como «creo», «me parece» o «en mi opinión».",
  },
  {
    pattern: /\bno\s+obstante\b/gi,
    severity: "voz",
    rule: "Conector adversativo (sección 3)",
    suggestion: "Prefiere «pero» como conector habitual o «sin embargo» en contrastes fuertes.",
  },
  {
    pattern: /\bhonestidad\b|\bhonest[oa]s?\b/gi,
    severity: "voz",
    rule: "Preferencia léxica de autor (sección 3)",
    suggestion: "Si te refieres a rectitud en el obrar o el decir, prefiere «honradez / honrado».",
  },
  {
    pattern: /\basum(ir|o|es|e|imos|en|iendo|ido)\s+que\b/gi,
    severity: "voz",
    rule: "«Suponer» antes que «asumir» (sección 3)",
    suggestion: "En sentido conjetural («dar por sentado»), escribe «suponer».",
  },
  {
    pattern: /\b(en\s+el\s+dinámico\s+mundo\s+actual|en\s+la\s+era\s+digital|es\s+importante\s+destacar\s+que|resulta\s+esencial\s+comprender\s+que)\b/gi,
    severity: "aviso",
    rule: "Prosa de plástico (sección 5)",
    suggestion: "Elimina la apertura intercambiable o el anuncio de importancia y entra directo en la idea.",
  },
  {
    pattern: /\b(un\s+tapiz\s+de|desbloquear\s+el\s+potencial|viaje\s+de\s+transformación|navegar\s+la\s+complejidad|disruptiv[oa]s?|de\s+clase\s+mundial)\b/gi,
    severity: "aviso",
    rule: "Cliché o adjetivo de catálogo (sección 5)",
    suggestion: "Sustituye el cliché por una descripción concreta y verificable.",
  },
  {
    pattern: /\b(con\s+base\s+a|en\s+base\s+a)\b/gi,
    severity: "error",
    rule: "Locución preposicional (sección 8)",
    suggestion: "Escribe «con base en» o «sobre la base de».",
  },
  {
    pattern: /\beventualmente\b/gi,
    severity: "error",
    rule: "Falso cognado censurado por el DPD (sección 8)",
    suggestion: "Si significa «al final» o «a la larga», escribe «finalmente» (no «eventualmente»).",
  },
  {
    pattern: /\bconsistentes?\b/gi,
    severity: "aviso",
    rule: "Posible calco del inglés (sección 8)",
    suggestion: "Considera «coherente», «congruente» o «constante».",
  },
  {
    pattern: /\bguión\b/gi,
    severity: "error",
    rule: "Tilde en monosílabo ortográfico (sección 6)",
    suggestion: "Escribe «guion» sin tilde según la Ortografía de la RAE.",
  },
  {
    pattern: /\baún\s+(así|cuando)\b/gi,
    severity: "error",
    rule: "Acentuación de «aun» (sección 6)",
    suggestion: "Escribe siempre «aun así» y «aun cuando» sin tilde.",
  },
  {
    pattern: /\d%/g,
    severity: "error",
    rule: "Espacio antes de porcentaje (sección 7)",
    suggestion: "Separa el símbolo «%» de la cifra con un espacio («50 %»).",
  },
  {
    pattern: /US\$|USD\s*\$/g,
    severity: "error",
    rule: "Formato de moneda (sección 7)",
    suggestion: "Usa «USD 45» o «$45», nunca «US$» ni «USD $».",
  },
  {
    pattern: /"[^"\n]{2,}"/g,
    severity: "aviso",
    rule: "Comillas rectas o inglesas (sección 7)",
    suggestion: "En textos nuevos en español, prefiere las comillas angulares («»).",
  },
];

export function analyzeSpanishStyle(text: string, register: RegisterKey): StyleReport {
  const clean = text.trim();
  const profile =
    REGISTER_PROFILES.find((p) => p.key === register) ?? REGISTER_PROFILES[0];

  if (!clean) {
    return {
      words: 0,
      paragraphs: 0,
      sentences: 0,
      avgWordsPerSentence: 0,
      longSentencesCount: 0,
      semicolonCount: 0,
      targetRangeLabel: profile.sentenceTarget,
      rhythmStatus: "en_rango",
      alerts: [],
    };
  }

  const words = clean.split(/\s+/).filter(Boolean).length;
  const paragraphs = clean
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean).length;

  const rawSentences = clean
    .replace(/\n+/g, " ")
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const sentences = Math.max(rawSentences.length, 1);
  const sentenceLengths = rawSentences.map((s) => s.split(/\s+/).filter(Boolean).length);
  const avgWordsPerSentence = Number((words / sentences).toFixed(1));
  const longSentencesCount = sentenceLengths.filter((len) => len >= 40).length;
  const semicolonCount = (clean.match(/;/g) || []).length;

  let rhythmStatus: "en_rango" | "breve" | "amplio" = "en_rango";
  if (avgWordsPerSentence < profile.targetMinWords) {
    rhythmStatus = "breve";
  } else if (avgWordsPerSentence > profile.targetMaxWords) {
    rhythmStatus = "amplio";
  }

  const alerts: StyleAlert[] = [];
  let idx = 0;

  for (const rule of PATTERN_RULES) {
    const matches = clean.match(rule.pattern);
    if (matches && matches.length > 0) {
      const uniqueMatches = Array.from(new Set(matches.map((m) => m.trim()))).slice(0, 3);
      alerts.push({
        id: `alert-${idx++}`,
        severity: rule.severity,
        rule: rule.rule,
        match: uniqueMatches.join(" · "),
        suggestion: rule.suggestion,
      });
    }
  }

  return {
    words,
    paragraphs,
    sentences,
    avgWordsPerSentence,
    longSentencesCount,
    semicolonCount,
    targetRangeLabel: profile.sentenceTarget,
    rhythmStatus,
    alerts,
  };
}
