"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Sparkles, AlertCircle, ScanLine } from "lucide-react";
import type { Issue } from "@/lib/spellchecker";

interface Props {
  issues: Issue[];
  scanning: boolean;
  hasText: boolean;
}

export function IssueList({ issues, scanning, hasText }: Props) {
  return (
    <Card className="relative overflow-hidden">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <AlertCircle className="h-4 w-4 text-primary" />
          Detected Issues
        </CardTitle>
        <CardDescription>
          {issues.length === 0 ? "No issues detected." : `${issues.length} issue(s) found.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="relative">
        {!hasText && <EmptyState />}

        {hasText && issues.length === 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col items-center justify-center gap-2 py-8 text-center"
          >
            <Sparkles className="h-8 w-8 text-emerald-500" />
            <p className="text-sm font-medium">All clear.</p>
            <p className="text-xs text-muted-foreground">
              Your text passed the lexical and grammar checks.
            </p>
          </motion.div>
        )}

        <ul className="space-y-2">
          <AnimatePresence initial={false}>
            {issues.slice(0, 50).map((issue, idx) => (
              <motion.li
                key={`${issue.start}-${issue.end}-${issue.kind}-${idx}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.15 }}
                className="rounded-md border bg-secondary/30 p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-block h-2 w-2 rounded-full ${
                        issue.kind === "spelling" ? "bg-destructive" : "bg-blue-500"
                      }`}
                      aria-hidden
                    />
                    <span className="font-mono text-sm font-semibold">{issue.value}</span>
                    <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      {issue.kind}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    pos {issue.start}–{issue.end}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{issue.message}</p>
                {issue.suggestions.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {issue.suggestions.slice(0, 5).map((s) => (
                      <span
                        key={s}
                        className="rounded border bg-background px-1.5 py-0.5 font-mono text-[11px]"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                )}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>

        {scanning && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/60 backdrop-blur-sm">
            <div className="flex items-center gap-2 text-sm text-primary">
              <ScanLine className="h-4 w-4 animate-pulse" />
              Scanning…
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
      <div className="relative flex h-14 w-14 items-center justify-center rounded-full border bg-secondary/40">
        <ScanLine className="h-6 w-6 text-primary" />
        <span className="absolute inset-0 animate-ping rounded-full border border-primary/30" />
      </div>
      <p className="text-sm font-medium">Awaiting input</p>
      <p className="max-w-xs text-xs text-muted-foreground">
        Paste text, type into the editor, or upload a <code>.txt</code> / <code>.md</code> file
        to begin lexical analysis.
      </p>
    </div>
  );
}
