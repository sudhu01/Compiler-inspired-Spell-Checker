# Compiler-Inspired Spell Checker

A real-time spell and grammar checker for the browser, built with **Next.js 14 (App Router)**, **Tailwind CSS**, and **Shadcn UI**. The entire analysis pipeline is modelled on the front-end stages of a classical compiler — every character you type is lexed, validated, and error-diagnosed entirely client-side with no network calls.

---

## Table of Contents

1. [Project Structure](#1-project-structure)
2. [System Design Overview](#2-system-design-overview)
3. [The Compiler Pipeline — Detailed](#3-the-compiler-pipeline--detailed)
   - [Stage 1 — Lexical Analyzer (Tokenizer)](#stage-1--lexical-analyzer-tokenizer)
   - [Stage 2 — Spelling Validator](#stage-2--spelling-validator)
   - [Stage 3 — Error Detector](#stage-3--error-detector)
   - [Stage 4 — Correction Engine (Levenshtein)](#stage-4--correction-engine-levenshtein)
   - [Stage 5 — Basic Grammar Pass](#stage-5--basic-grammar-pass)
4. [Parsing Techniques Used](#4-parsing-techniques-used)
5. [Data Flow Diagram](#5-data-flow-diagram)
6. [UI Architecture](#6-ui-architecture)
7. [Key Design Decisions](#7-key-design-decisions)
8. [Running the Project](#8-running-the-project)
9. [Extending the System](#9-extending-the-system)

---

## 1. Project Structure

```
/
├── app/
│   ├── layout.tsx          Root layout, dark-mode class, ToastProvider
│   └── page.tsx            Shell page — header, footer, Dashboard mount
├── components/
│   ├── spell-checker/
│   │   ├── Dashboard.tsx          Orchestrates state: text, analysis, scanning
│   │   ├── EditorPanel.tsx        Textarea + transparent highlight overlay + file upload
│   │   ├── HighlightedOverlay.tsx Renders issue spans (red/blue wavy underlines)
│   │   ├── IssueList.tsx          Animated list of all detected issues + empty state
│   │   ├── StatsPanel.tsx         Word count, error density, corrected % stats
│   │   └── PipelinePanel.tsx      Visualises the 5 compiler stages in the sidebar
│   ├── ui/
│   │   ├── button.tsx, card.tsx, textarea.tsx   Shadcn primitives
│   │   ├── popover.tsx                          Radix-based suggestion popover
│   │   ├── toast.tsx + use-toast.tsx            Toast system (context + Radix)
│   └── theme-toggle.tsx    Sun/moon toggle, persists to localStorage
├── lib/
│   ├── spellchecker.ts     The compiler pipeline (tokenize → validate → suggest → grammar)
│   ├── dictionary.ts       ~2 000-word local dictionary + contractions (client-side Set)
│   └── utils.ts            cn() helper (clsx + tailwind-merge)
└── tailwind.config.ts      Custom scan-line animation, Shadcn CSS variable mapping
```

---

## 2. System Design Overview

```
User Input (keystroke / file upload)
          │
          ▼
    ┌─────────────┐       180 ms debounce
    │  Dashboard  │ ──────────────────────────►  analyze(text)
    └─────────────┘                                    │
          │                              ┌─────────────▼─────────────┐
          │                              │   lib/spellchecker.ts      │
          │                              │                             │
          │                              │  Stage 1: tokenize()        │
          │                              │  Stage 2: isMisspelled()    │
          │                              │  Stage 3: flag errors        │
          │                              │  Stage 4: suggest()         │
          │                              │  Stage 5: checkGrammar()    │
          │                              └──────────┬──────────────────┘
          │                                         │
          │                              AnalysisResult { tokens, issues, wordCount }
          │                                         │
          ├── EditorPanel ◄─────────────────────────┤
          │   └── HighlightedOverlay (spans)         │
          │       └── Popover on click               │
          ├── StatsPanel ◄───────────────────────────┤
          └── IssueList  ◄───────────────────────────┘
```

The `analyze()` function is a **pure function** — it takes a string and returns a typed result object. Every React component is just a view over that result. This separation means the entire pipeline can be unit-tested without any DOM.

---

## 3. The Compiler Pipeline — Detailed

The `analyze()` orchestrator in [lib/spellchecker.ts](lib/spellchecker.ts) mirrors the front half of a classical compiler:

```
Source text  →  Tokens  →  Symbol table lookup  →  Diagnostics  →  Suggestions
              (Lexer)      (Validator)              (Error list)    (Repair engine)
```

### Stage 1 — Lexical Analyzer (Tokenizer)

**File:** `lib/spellchecker.ts` → `tokenize(input: string): Token[]`

The tokenizer is a **single-pass, character-by-character scanner** — the same strategy used by production compiler front-ends (GCC, Clang, TypeScript itself). There is no regular-expression engine involved; instead the scanner maintains a single integer cursor `i` and decides what token to emit based on the *leading character class* of the current position.

```
Input string:  "Hello,  wrld!"
                │
                ▼
          cursor i = 0
                │
   isLetter('H') → consume until non-word → Token { type:"Word",  value:"Hello", start:0, end:5 }
   isPunct(',')  → single char            → Token { type:"Punct", value:",",     start:5, end:6 }
   isSpace(' ')  → consume all spaces     → Token { type:"Space", value:"  ",    start:6, end:8 }
   isLetter('w') → consume until non-word → Token { type:"Word",  value:"wrld",  start:8, end:12 }
   isPunct('!')  → single char            → Token { type:"Punct", value:"!",     start:12,end:13 }
```

**Token types defined:**

| Type          | Trigger                                | Examples                    |
|---------------|----------------------------------------|-----------------------------|
| `Word`        | Letter (`[A-Za-z]`) or apostrophe      | `hello`, `don't`, `O'Brien` |
| `Number`      | Digit (`0-9`)                          | `42`, `3.14`, `1,000`       |
| `Punctuation` | Everything else (single char each)     | `,`, `.`, `!`, `"`          |
| `Whitespace`  | `\s` — runs of spaces/tabs/newlines    | ` `, `\n`, `  `             |

Every token carries a **`start` and `end` character offset** into the original string. These offsets are the spine of the whole system — every issue, every overlay span, and every correction is expressed as `[start, end)` into the raw input. When a suggestion is applied, it becomes a simple string slice-and-replace using those two numbers.

**Apostrophe handling:** The scanner includes `'` and `'` (Unicode right single quote) as word characters so contractions (`don't`, `it's`) are tokenised as single `Word` tokens. Trailing apostrophes with no following letter are stripped (`test'` → `test`).

---

### Stage 2 — Spelling Validator

**File:** `lib/spellchecker.ts` → `isMisspelled()`, `lib/dictionary.ts`

After tokenisation, every `Word` token is looked up in the dictionary. The dictionary is a ~2 000-word JavaScript array pre-converted at module initialisation into an **ES6 `Set<string>`**, giving O(1) average-case lookup instead of O(n) linear scan.

```typescript
// Lazy-initialise once, reuse across all calls
let DICT_SET: Set<string> | null = null;
export function getDictionarySet(): Set<string> {
  if (!DICT_SET) DICT_SET = new Set([...DICTIONARY, ...CONTRACTIONS].map(w => w.toLowerCase()));
  return DICT_SET;
}
```

Validation rules applied in order:
1. Lowercase and normalise curly apostrophes to straight ones.
2. Direct `Set.has()` lookup — hit → valid, miss → candidate for Stage 3.
3. Possessive check: if the word ends in `'s`, strip the suffix and look up the base (`compiler's` → look up `compiler`).

---

### Stage 3 — Error Detector

Still within `analyze()`. Any `Word` token that fails Stage 2 produces an `Issue` object:

```typescript
interface Issue {
  kind: "spelling" | "grammar";
  message: string;
  start: number;     // character offset in original string
  end: number;
  value: string;     // the offending text
  suggestions: string[];
  replacement?: string; // pre-computed replacement for grammar fixes
}
```

The issue list is the compiler's *diagnostic list* — analogous to the array of `Diagnostic` objects TypeScript's Language Service emits. The UI consumes it verbatim; it never re-parses.

---

### Stage 4 — Correction Engine (Levenshtein Distance)

**File:** `lib/spellchecker.ts` → `levenshtein()`, `suggest()`

For each flagged word, the engine searches the dictionary for the nearest candidates using **Levenshtein Edit Distance** — the minimum number of single-character insertions, deletions, or substitutions needed to transform one string into another.

**Algorithm — two-row dynamic programming:**

The full O(m × n) DP table is compressed to two rows because each row only depends on the previous one:

```
levenshtein("wrld", "world"):

       ""  w  o  r  l  d
  ""  [ 0  1  2  3  4  5 ]   ← prev row
  w   [ 1  0  1  2  3  4 ]
  r   [ 2  1  1  1  2  3 ]
  l   [ 3  2  2  2  1  2 ]
  d   [ 4  3  3  3  2  1 ]   ← answer: 1 (one insertion: 'o')
```

Space complexity is **O(min(m, n))** — only two arrays of length `|b|+1` are allocated, not a full matrix.

**Pruning for real-time performance:**

Running Levenshtein against every word in the dictionary on every keystroke would be O(dictionary × word_length²). Two pruning rules keep this fast:

1. **Length gate:** Skip any dictionary word whose length differs from the query by more than 2 (widened to 3 on a second pass if no results found). A word with distance ≤ 2 cannot differ in length by more than 2.
2. **First-character gate:** For words of length ≥ 4, skip dictionary words whose first *and* second character both differ from the query's first character. Most typos preserve the starting letter.

After scoring, candidates are sorted by `(distance ASC, word_length ASC)` and de-duplicated. **Case is preserved** in suggestions: if the original word was title-cased (`Wrld`) the suggestion is returned title-cased (`World`); all-caps input returns all-caps suggestions.

---

### Stage 5 — Basic Grammar Pass

**File:** `lib/spellchecker.ts` → `checkGrammar()`

This stage performs two pattern-based grammar checks using the already-available token stream. This is analogous to a compiler's *semantic analysis* phase — instead of type errors, it finds agreement errors.

**Rule 1 — Multiple spaces**

A regex `/[ \t]{2,}/g` is run over the raw input string. Because the tokeniser already produced `Whitespace` tokens, we could walk the token stream instead, but the regex is simpler and captures exact span offsets directly. Each match becomes a `grammar` issue with `replacement: " "` pre-set, so applying the suggestion is a direct string splice — no further computation.

**Rule 2 — a / an agreement**

The token stream is walked linearly. When a `Word` token with value `"a"` or `"an"` is found, the next `Word` token (skipping whitespace and punctuation, stopping at sentence-ending punctuation) is inspected:

```
"a orange"  →  next word "orange" →  startsWithVowelSound("orange") = true
              → issue: use "an" before vowel sound
```

`startsWithVowelSound()` uses a short exception list for the two well-known edge-case classes:
- **Silent-H words** (`hour`, `honest`, `honor`, `heir`) — begin with a consonant letter but a vowel sound, so they take `"an"`.
- **Consonant-Y/U words** (`university`, `user`, `unicorn`, `one`, `once`) — begin with a vowel letter but a consonant sound (`/juː/`, `/wʌn/`), so they take `"a"`.

---

## 4. Parsing Techniques Used

| Technique | Where Applied | Purpose |
|---|---|---|
| **Hand-written top-down scanner** | `tokenize()` | Single-pass O(n) lexer with no backtracking; cursor advances monotonically |
| **Maximal munch (greedy scan)** | `tokenize()` — inner `while` loops | Always consumes the longest valid token (e.g. `"don't"` as one Word, not three) |
| **Character-class dispatch** | Top of the main `while` loop | Branches on `isLetter`, `isDigit`, `isWhitespace` — equivalent to a DFA's state transitions |
| **Hash-set symbol table** | `getDictionarySet()` | O(1) lookup; the same structure compilers use for identifier interning |
| **Span-based source map** | `Token.start / Token.end` | Every token and issue carries its position in the original source so the UI can highlight it precisely without re-parsing |
| **Dynamic programming (DP)** | `levenshtein()` | Two-row DP computes edit distance in O(m×n) time with O(n) space |
| **Linear token-stream walk** | `checkGrammar()` | Sequential scan over the token array to detect contextual errors — analogous to a simple recursive-descent parser with one token of lookahead |
| **Regex pattern matching** | Double-space detection | Applied to raw input for span-accurate whitespace diagnostics |
| **Pure-function orchestrator** | `analyze()` | Stateless pipeline composition; same input always yields same output — enables React's `useMemo` caching |

---

## 5. Data Flow Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                        User Input                               │
│          (keystroke in textarea  OR  file upload)               │
└──────────────────────────────┬──────────────────────────────────┘
                               │  raw string
                               ▼
                    ┌──────────────────┐
                    │   tokenize()     │  ← Stage 1: Lexical Analysis
                    │  single-pass     │
                    │  character scan  │
                    └────────┬─────────┘
                             │  Token[]  { type, value, start, end }
                             ▼
                    ┌──────────────────┐
                    │ isMisspelled()   │  ← Stage 2: Spelling Validation
                    │ Set<string>      │     O(1) hash lookup
                    │ dictionary lookup│
                    └────────┬─────────┘
                             │  Word tokens that miss the dictionary
                             ▼
                    ┌──────────────────┐
                    │  Error Detector  │  ← Stage 3: Diagnostic emission
                    │  build Issue[]   │     { kind, start, end, value }
                    └────────┬─────────┘
                             │
                             ▼
                    ┌──────────────────┐
                    │   suggest()      │  ← Stage 4: Correction Engine
                    │  Levenshtein DP  │     ranked candidates, case-preserved
                    │  + pruning       │
                    └────────┬─────────┘
                             │  Issue[].suggestions filled
                             ▼
                    ┌──────────────────┐
                    │ checkGrammar()   │  ← Stage 5: Grammar / Semantic pass
                    │ token-stream walk│     a/an, double spaces
                    │ + regex pass     │
                    └────────┬─────────┘
                             │
                    AnalysisResult { tokens, issues[], wordCount }
                             │
           ┌─────────────────┼─────────────────┐
           ▼                 ▼                  ▼
   HighlightedOverlay    StatsPanel         IssueList
   (spans over textarea) (word count,       (scrollable
   click → Popover        density, %)        diagnostics)
   → applySuggestion()
      string[start..end]
      replace → setText()
```

---

## 6. UI Architecture

### Overlay technique

The editor uses a **two-layer stack** inside a single `position: relative` container:

```
┌──────────────────────────────────────────┐
│  z-index 10 : <textarea>                 │  ← receives all keystrokes
│  (text is transparent / caret visible)   │
│                                          │
│  z-index 1  : HighlightedOverlay <div>   │  ← absolutely positioned, same padding/font
│  (pointer-events: none on container,     │
│   pointer-events: auto on issue spans)   │
│                                          │
│  z-index 20 : scan-line overlay          │  ← animates during file upload
└──────────────────────────────────────────┘
```

The overlay `<div>` renders the exact same text as the `<textarea>`, using the same `font-mono`, `text-sm`, `leading-6`, and `p-4` classes. Issue spans receive CSS `text-decoration: underline wavy` — red for spelling, blue for grammar. The textarea text itself is set to `color: transparent` so only the overlay text is visible, but the native cursor and selection remain functional because the textarea sits on top.

**Scroll sync:** An `onScroll` handler on the `<textarea>` mirrors `scrollTop` to the overlay wrapper so the highlights stay aligned when the text is longer than the viewport.

### Suggestion Popover

Clicking an underlined span calls `onIssueClick(issue, rect)`. The bounding `DOMRect` of the span is translated to coordinates relative to the editor wrapper, and a `<PopoverAnchor>` is positioned there as a 1×1 invisible element — Radix UI's `PopoverPrimitive` handles the floating positioning from there.

### Debounce

`Dashboard.tsx` separates `text` (updated synchronously on every keystroke for immediate textarea feedback) from `debounced` (updated 180 ms after the last keystroke, which drives `analyze()`). This prevents the Levenshtein pass from running on every single character and keeps the UI at 60 fps.

---

## 7. Key Design Decisions

**Why a hand-written scanner instead of `String.split()` or regex tokenisation?**
`String.split()` destroys position information. Regex-based tokenisers require back-tracking or complex alternations. A hand-written cursor-based scanner produces tokens with exact `[start, end)` offsets in a single pass — the offsets are essential for the overlay highlight and for applying corrections via string splice.

**Why Levenshtein and not phonetic algorithms (Soundex, Metaphone)?**
Levenshtein handles typographical errors (transpositions, fat-finger misses) directly, which are the most common source of misspellings in typed text. Phonetic algorithms are better for mis-heard speech. The two-row DP implementation keeps it fast enough for a ~2k dictionary entirely on the main thread.

**Why a local dictionary instead of a spell-check API?**
Zero latency, works offline, no API keys, no privacy leakage. The Set-backed dictionary gives O(1) lookup. The trade-off is coverage — a production system would extend this with a larger word list (e.g. a filtered subset of the 10k most common English words).

**Why pure functions for the pipeline?**
`analyze()` is a pure function. React's `useMemo(()=> analyze(debounced), [debounced])` guarantees the pipeline runs only when the debounced text changes, and the result is referentially stable between renders. This also makes the pipeline trivially testable.

---

## 8. Running the Project

```bash
# Install dependencies
npm install

# Start development server
npm run dev
# → http://localhost:3000

# Production build
npm run build && npm start
```

**Requirements:** Node.js 18+.

---

## 9. Extending the System

| Goal | Where to change |
|---|---|
| Larger dictionary | `lib/dictionary.ts` — add words to the `DICTIONARY` array |
| Load dictionary from JSON at runtime | Replace the static array with a `fetch()` in a React `useEffect`, initialise the Set lazily |
| More grammar rules (subject-verb agreement, tense) | Add rules to `checkGrammar()` in `lib/spellchecker.ts`; they receive the full `Token[]` stream |
| Better suggestion ranking (frequency-weighted) | Attach a frequency score to each dictionary word; sort by `(distance, 1/frequency)` |
| Multi-language support | Swap `getDictionarySet()` for a locale-keyed map; parameterise `tokenize()` with a locale-aware word-character predicate |
| Server-side analysis (larger dictionaries) | Move `analyze()` to a Next.js Route Handler; the `Issue[]` shape is already serialisable JSON |
| Unit tests | `lib/spellchecker.ts` is a pure module — import and test `tokenize`, `levenshtein`, `suggest`, `analyze` directly with Vitest or Jest |
