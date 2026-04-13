import { getDictionarySet, DICTIONARY } from "./dictionary";

// ---------- Types ----------
export type TokenType = "Word" | "Punctuation" | "Whitespace" | "Number";

export interface Token {
  type: TokenType;
  value: string;
  start: number;
  end: number;
}

export type IssueKind = "spelling" | "grammar";

export interface Issue {
  kind: IssueKind;
  message: string;
  start: number;
  end: number;
  value: string;
  suggestions: string[];
  // For whitespace/grammar spans, a proposed replacement string
  replacement?: string;
}

export interface AnalysisResult {
  tokens: Token[];
  issues: Issue[];
  wordCount: number;
}

// ---------- Stage 1: Lexical Analyzer ----------
// Single-pass tokenizer. Classifies by leading character.
export function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = input.length;

  const isDigit = (c: string) => c >= "0" && c <= "9";
  const isLetter = (c: string) => /[A-Za-z]/.test(c);
  const isWordChar = (c: string) => isLetter(c) || c === "'" || c === "\u2019";
  const isWhitespace = (c: string) => /\s/.test(c);

  while (i < n) {
    const c = input[i];
    const start = i;

    if (isWhitespace(c)) {
      while (i < n && isWhitespace(input[i])) i++;
      tokens.push({ type: "Whitespace", value: input.slice(start, i), start, end: i });
      continue;
    }

    if (isDigit(c)) {
      while (i < n && (isDigit(input[i]) || input[i] === "." || input[i] === ",")) i++;
      tokens.push({ type: "Number", value: input.slice(start, i), start, end: i });
      continue;
    }

    if (isLetter(c)) {
      while (i < n && isWordChar(input[i])) i++;
      // Trim trailing apostrophes that weren't followed by letters
      let end = i;
      while (end > start + 1 && (input[end - 1] === "'" || input[end - 1] === "\u2019")) end--;
      tokens.push({ type: "Word", value: input.slice(start, end), start, end });
      i = end;
      continue;
    }

    // Everything else: punctuation (single char per token keeps spans precise)
    tokens.push({ type: "Punctuation", value: c, start, end: i + 1 });
    i++;
  }

  return tokens;
}

// ---------- Stage 4: Correction Engine (Levenshtein) ----------
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const al = a.length, bl = b.length;
  if (al === 0) return bl;
  if (bl === 0) return al;

  // Two-row DP for O(min(a,b)) memory
  const prev = new Array(bl + 1);
  const curr = new Array(bl + 1);
  for (let j = 0; j <= bl; j++) prev[j] = j;

  for (let i = 1; i <= al; i++) {
    curr[0] = i;
    const ac = a.charCodeAt(i - 1);
    for (let j = 1; j <= bl; j++) {
      const cost = ac === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(
        curr[j - 1] + 1,       // insert
        prev[j] + 1,           // delete
        prev[j - 1] + cost     // substitute
      );
    }
    for (let j = 0; j <= bl; j++) prev[j] = curr[j];
  }
  return prev[bl];
}

const DICT_ARRAY_LOWER = DICTIONARY.map((w) => w.toLowerCase());

export function suggest(word: string, max = 5): string[] {
  const w = word.toLowerCase();
  const firstChar = w[0];
  const candidates: { word: string; d: number }[] = [];

  // Prune: only consider words whose length is within 2 and share first letter OR very short words
  for (const cand of DICT_ARRAY_LOWER) {
    if (Math.abs(cand.length - w.length) > 2) continue;
    if (w.length >= 4 && cand[0] !== firstChar && cand[1] !== firstChar) continue;
    const d = levenshtein(w, cand);
    if (d <= 2) candidates.push({ word: cand, d });
  }

  // If nothing, widen search
  if (candidates.length === 0) {
    for (const cand of DICT_ARRAY_LOWER) {
      if (Math.abs(cand.length - w.length) > 3) continue;
      const d = levenshtein(w, cand);
      if (d <= 3) candidates.push({ word: cand, d });
    }
  }

  candidates.sort((a, b) => a.d - b.d || a.word.length - b.word.length);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of candidates) {
    if (seen.has(c.word)) continue;
    seen.add(c.word);
    out.push(preserveCase(word, c.word));
    if (out.length >= max) break;
  }
  return out;
}

function preserveCase(original: string, suggestion: string): string {
  if (original === original.toUpperCase()) return suggestion.toUpperCase();
  if (original[0] === original[0]?.toUpperCase()) {
    return suggestion.charAt(0).toUpperCase() + suggestion.slice(1);
  }
  return suggestion;
}

// ---------- Stage 2+3: Spelling Validator / Error Detector ----------
function isMisspelled(word: string): boolean {
  if (!word) return false;
  const dict = getDictionarySet();
  const lower = word.toLowerCase().replace(/\u2019/g, "'");
  if (dict.has(lower)) return false;
  // Accept words with trailing 's possessive
  if (lower.endsWith("'s") && dict.has(lower.slice(0, -2))) return false;
  return true;
}

// ---------- Stage 5: Basic Grammar Checks ----------
function startsWithVowelSound(nextWord: string): boolean {
  if (!nextWord) return false;
  const w = nextWord.toLowerCase();
  // Exceptions: words starting with consonant letter but vowel sound, and vice versa.
  const vowelSoundExceptions = ["hour", "honest", "honor", "heir"]; // "h" silent
  const consonantSoundExceptions = ["university", "user", "unicorn", "european", "one", "once", "useful", "unit", "united", "use"];
  for (const w2 of consonantSoundExceptions) if (w.startsWith(w2)) return false;
  for (const w2 of vowelSoundExceptions) if (w.startsWith(w2)) return true;
  return /^[aeiou]/.test(w);
}

function checkGrammar(input: string, tokens: Token[]): Issue[] {
  const issues: Issue[] = [];

  // Double (or more) spaces — only flag sequences of plain spaces, not newlines
  const dsRegex = /[ \t]{2,}/g;
  let m: RegExpExecArray | null;
  while ((m = dsRegex.exec(input)) !== null) {
    issues.push({
      kind: "grammar",
      message: `Multiple spaces (${m[0].length}) — should be a single space.`,
      start: m.index,
      end: m.index + m[0].length,
      value: m[0],
      suggestions: ["(single space)"],
      replacement: " ",
    });
  }

  // a / an usage: find Word tokens "a" or "an" followed by next Word token
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type !== "Word") continue;
    const lower = t.value.toLowerCase();
    if (lower !== "a" && lower !== "an") continue;

    // Find next Word token
    let next: Token | null = null;
    for (let j = i + 1; j < tokens.length; j++) {
      if (tokens[j].type === "Word") {
        next = tokens[j];
        break;
      }
      if (tokens[j].type === "Punctuation" && /[.!?;:]/.test(tokens[j].value)) break;
    }
    if (!next) continue;

    const vowelSound = startsWithVowelSound(next.value);
    if (lower === "a" && vowelSound) {
      const fixed = t.value === "A" ? "An" : "an";
      issues.push({
        kind: "grammar",
        message: `Use "${fixed}" before "${next.value}" (vowel sound).`,
        start: t.start,
        end: t.end,
        value: t.value,
        suggestions: [fixed],
        replacement: fixed,
      });
    } else if (lower === "an" && !vowelSound) {
      const fixed = t.value === "An" ? "A" : "a";
      issues.push({
        kind: "grammar",
        message: `Use "${fixed}" before "${next.value}" (consonant sound).`,
        start: t.start,
        end: t.end,
        value: t.value,
        suggestions: [fixed],
        replacement: fixed,
      });
    }
  }

  return issues;
}

// ---------- Orchestrator ----------
export function analyze(input: string): AnalysisResult {
  const tokens = tokenize(input);
  const issues: Issue[] = [];
  let wordCount = 0;

  for (const t of tokens) {
    if (t.type !== "Word") continue;
    wordCount++;
    if (isMisspelled(t.value)) {
      issues.push({
        kind: "spelling",
        message: `"${t.value}" is not in the dictionary.`,
        start: t.start,
        end: t.end,
        value: t.value,
        suggestions: suggest(t.value),
      });
    }
  }

  issues.push(...checkGrammar(input, tokens));
  issues.sort((a, b) => a.start - b.start);

  return { tokens, issues, wordCount };
}
