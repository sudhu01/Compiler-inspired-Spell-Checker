"use client";

import * as React from "react";
import type { Issue } from "@/lib/spellchecker";

interface Props {
  text: string;
  issues: Issue[];
  onIssueClick: (issue: Issue, rect: DOMRect) => void;
}

// Renders the same text as the textarea but visually overlays styled spans
// for issues. Pointer-events are enabled only on issue spans.
export function HighlightedOverlay({ text, issues, onIssueClick }: Props) {
  const segments = React.useMemo(() => buildSegments(text, issues), [text, issues]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 whitespace-pre-wrap break-words p-4 font-mono text-sm leading-6 text-transparent"
    >
      {segments.map((seg, idx) => {
        if (seg.kind === "text") {
          return <span key={idx}>{seg.value}</span>;
        }
        const cls = seg.issue.kind === "spelling" ? "err-spell" : "err-grammar";
        return (
          <span
            key={idx}
            className={`pointer-events-auto ${cls}`}
            onClick={(e) => {
              const rect = (e.target as HTMLElement).getBoundingClientRect();
              onIssueClick(seg.issue, rect);
            }}
          >
            {seg.value}
          </span>
        );
      })}
      {/* Trailing newline so wrapping matches textarea */}
      {"\n"}
    </div>
  );
}

type Seg =
  | { kind: "text"; value: string }
  | { kind: "issue"; value: string; issue: Issue };

function buildSegments(text: string, issues: Issue[]): Seg[] {
  if (issues.length === 0) return [{ kind: "text", value: text }];
  const sorted = [...issues].sort((a, b) => a.start - b.start);
  const out: Seg[] = [];
  let cursor = 0;
  for (const issue of sorted) {
    if (issue.start < cursor) continue; // overlap; skip
    if (issue.start > cursor) {
      out.push({ kind: "text", value: text.slice(cursor, issue.start) });
    }
    out.push({ kind: "issue", value: text.slice(issue.start, issue.end), issue });
    cursor = issue.end;
  }
  if (cursor < text.length) out.push({ kind: "text", value: text.slice(cursor) });
  return out;
}
