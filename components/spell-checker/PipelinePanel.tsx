"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Binary, BookOpen, Search, Wand2, Languages } from "lucide-react";

const stages = [
  { icon: Binary, name: "Lexical Analyzer", desc: "Tokenize: Word · Punct · Space · Number" },
  { icon: BookOpen, name: "Spelling Validator", desc: "Compare against dictionary set" },
  { icon: Search, name: "Error Detector", desc: "Flag tokens with no match" },
  { icon: Wand2, name: "Correction Engine", desc: "Levenshtein-ranked suggestions" },
  { icon: Languages, name: "Grammar Pass", desc: "a/an usage · multiple spaces" },
];

export function PipelinePanel() {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Compiler Pipeline</CardTitle>
      </CardHeader>
      <CardContent>
        <ol className="space-y-2">
          {stages.map((s, i) => {
            const Icon = s.icon;
            return (
              <li
                key={s.name}
                className="flex items-start gap-3 rounded-md border bg-secondary/30 p-2.5"
              >
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border bg-background text-primary">
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-muted-foreground">
                      0{i + 1}
                    </span>
                    <span className="text-sm font-medium">{s.name}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">{s.desc}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
}
