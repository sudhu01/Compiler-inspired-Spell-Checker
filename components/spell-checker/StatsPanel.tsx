"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Activity, AlertTriangle, CheckCircle2, Hash } from "lucide-react";
import type { Issue } from "@/lib/spellchecker";

interface Props {
  wordCount: number;
  issues: Issue[];
  initialIssueCount: number;
}

export function StatsPanel({ wordCount, issues, initialIssueCount }: Props) {
  const spelling = issues.filter((i) => i.kind === "spelling").length;
  const grammar = issues.filter((i) => i.kind === "grammar").length;
  const total = issues.length;

  const errorDensity = wordCount > 0 ? ((total / wordCount) * 100) : 0;
  const correctedPct =
    initialIssueCount > 0
      ? Math.max(0, Math.min(100, ((initialIssueCount - total) / initialIssueCount) * 100))
      : 0;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Activity className="h-4 w-4 text-primary" />
          Statistics
        </CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-3">
        <Stat
          icon={<Hash className="h-4 w-4" />}
          label="Words"
          value={wordCount.toLocaleString()}
        />
        <Stat
          icon={<AlertTriangle className="h-4 w-4 text-destructive" />}
          label="Errors"
          value={total.toString()}
          sublabel={`${spelling} spell · ${grammar} grammar`}
        />
        <Stat
          icon={<Activity className="h-4 w-4" />}
          label="Error Density"
          value={`${errorDensity.toFixed(1)}%`}
          sublabel="errors / words"
        />
        <Stat
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-500" />}
          label="Corrected"
          value={`${correctedPct.toFixed(0)}%`}
          sublabel={`${initialIssueCount} initial`}
        />
      </CardContent>
    </Card>
  );
}

function Stat({
  icon,
  label,
  value,
  sublabel,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sublabel?: string;
}) {
  return (
    <div className="rounded-lg border bg-secondary/40 p-3">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {icon}
        <span>{label}</span>
      </div>
      <motion.div
        key={value}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        className="mt-1 font-mono text-2xl font-semibold tracking-tight"
      >
        {value}
      </motion.div>
      {sublabel && (
        <div className="text-[11px] text-muted-foreground">{sublabel}</div>
      )}
    </div>
  );
}
