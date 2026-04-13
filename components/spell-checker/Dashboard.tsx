"use client";

import * as React from "react";
import { EditorPanel } from "./EditorPanel";
import { StatsPanel } from "./StatsPanel";
import { IssueList } from "./IssueList";
import { PipelinePanel } from "./PipelinePanel";
import { analyze } from "@/lib/spellchecker";

const SAMPLE = `Welcome to the compilr inspired spell checker.
This is a exemple of a sentance with mispellings and  double spaces.
Try editing or upload a .txt file.`;

export function Dashboard() {
  const [text, setText] = React.useState<string>(SAMPLE);
  const [scanning, setScanning] = React.useState(false);
  const [debounced, setDebounced] = React.useState(text);

  // Debounce analysis to keep typing smooth
  React.useEffect(() => {
    const t = setTimeout(() => setDebounced(text), 180);
    return () => clearTimeout(t);
  }, [text]);

  const result = React.useMemo(() => analyze(debounced), [debounced]);

  // Track initial issue count (per text "session") for Corrected %
  const initialRef = React.useRef<{ key: string; count: number }>({ key: "", count: 0 });
  const sessionKey = React.useMemo(
    () => `${debounced.length}-${debounced.slice(0, 32)}`,
    // recompute only when text length or prefix changes a lot — but we want a stable ref
    // so we lock initial on first non-empty analysis
    [debounced]
  );

  React.useEffect(() => {
    if (!debounced.trim()) {
      initialRef.current = { key: "", count: 0 };
      return;
    }
    if (initialRef.current.key === "") {
      initialRef.current = { key: sessionKey, count: result.issues.length };
    }
  }, [debounced, sessionKey, result.issues.length]);

  // Reset baseline when user clears text
  const handleSetText = (v: string) => {
    if (v === "") initialRef.current = { key: "", count: 0 };
    if (text === "" && v !== "") initialRef.current = { key: "", count: 0 };
    setText(v);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <EditorPanel
          text={text}
          setText={handleSetText}
          issues={result.issues}
          scanning={scanning}
          setScanning={setScanning}
        />
      </div>
      <div className="space-y-6">
        <StatsPanel
          wordCount={result.wordCount}
          issues={result.issues}
          initialIssueCount={initialRef.current.count}
        />
        <PipelinePanel />
      </div>
      <div className="lg:col-span-3">
        <IssueList issues={result.issues} scanning={scanning} hasText={!!debounced.trim()} />
      </div>
    </div>
  );
}
