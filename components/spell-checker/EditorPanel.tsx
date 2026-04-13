"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Upload, Wand2, Trash2, FileText } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import type { Issue } from "@/lib/spellchecker";
import { HighlightedOverlay } from "./HighlightedOverlay";

interface Props {
  text: string;
  setText: (v: string) => void;
  issues: Issue[];
  scanning: boolean;
  setScanning: (v: boolean) => void;
}

export function EditorPanel({ text, setText, issues, scanning, setScanning }: Props) {
  const { toast } = useToast();
  const fileRef = React.useRef<HTMLInputElement>(null);
  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const taRef = React.useRef<HTMLTextAreaElement>(null);

  const [activeIssue, setActiveIssue] = React.useState<Issue | null>(null);
  const [anchor, setAnchor] = React.useState<{ x: number; y: number } | null>(null);

  const handleFile = async (file: File) => {
    const ok = /\.(txt|md)$/i.test(file.name);
    if (!ok) {
      toast({
        title: "Unsupported file",
        description: "Please upload a .txt or .md file.",
        variant: "destructive",
      });
      return;
    }
    setScanning(true);
    const content = await file.text();
    // Brief delay for the scanning effect to be perceivable
    await new Promise((r) => setTimeout(r, 700));
    setText(content);
    setScanning(false);
    toast({ title: "File parsed", description: `${file.name} (${content.length} chars).` });
  };

  const onPickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) handleFile(f);
    e.target.value = "";
  };

  const onIssueClick = (issue: Issue, rect: DOMRect) => {
    const wrap = wrapperRef.current?.getBoundingClientRect();
    if (!wrap) return;
    setActiveIssue(issue);
    setAnchor({ x: rect.left - wrap.left + rect.width / 2, y: rect.bottom - wrap.top });
  };

  const applySuggestion = (suggestion: string) => {
    if (!activeIssue) return;
    const replacement = activeIssue.replacement ?? suggestion;
    if (suggestion === "(single space)" && activeIssue.replacement) {
      // grammar double-space: just use replacement
    }
    const real = activeIssue.replacement ? activeIssue.replacement : suggestion;
    const next = text.slice(0, activeIssue.start) + real + text.slice(activeIssue.end);
    setText(next);
    setActiveIssue(null);
    setAnchor(null);
    toast({ title: "Replaced", description: `"${activeIssue.value}" → "${real}"` });
  };

  // Keep overlay scroll in sync with textarea
  const overlayWrapRef = React.useRef<HTMLDivElement>(null);
  const onScroll = () => {
    if (overlayWrapRef.current && taRef.current) {
      overlayWrapRef.current.scrollTop = taRef.current.scrollTop;
    }
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-row items-start justify-between space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            Source
          </CardTitle>
          <CardDescription>
            Lex → Validate → Detect → Suggest. Click any underline for fixes.
          </CardDescription>
        </div>
        <div className="flex gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.md,text/plain,text/markdown"
            className="hidden"
            onChange={onPickFile}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileRef.current?.click()}
            aria-label="Upload .txt or .md file"
          >
            <Upload className="h-4 w-4" />
            Upload
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setText("")}
            disabled={!text}
            aria-label="Clear text"
          >
            <Trash2 className="h-4 w-4" />
            Clear
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div
          ref={wrapperRef}
          className="relative rounded-md border border-input bg-background"
        >
          <div
            ref={overlayWrapRef}
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-md"
          >
            <HighlightedOverlay text={text} issues={issues} onIssueClick={onIssueClick} />
          </div>
          <textarea
            ref={taRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onScroll={onScroll}
            spellCheck={false}
            placeholder="Start typing or paste text here. Try: 'I have an apple and a orange. This is wrng.'"
            className="relative z-10 block min-h-[360px] w-full resize-y bg-transparent p-4 font-mono text-sm leading-6 text-foreground caret-foreground outline-none placeholder:text-muted-foreground"
          />

          <AnimatePresence>
            {scanning && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="scan-overlay z-20 rounded-md"
              />
            )}
          </AnimatePresence>

          {/* Suggestion popover anchored to the clicked underline */}
          <Popover
            open={!!activeIssue}
            onOpenChange={(o) => {
              if (!o) {
                setActiveIssue(null);
                setAnchor(null);
              }
            }}
          >
            <PopoverAnchor asChild>
              <span
                aria-hidden
                style={{
                  position: "absolute",
                  left: anchor?.x ?? 0,
                  top: anchor?.y ?? 0,
                  width: 1,
                  height: 1,
                }}
              />
            </PopoverAnchor>
            <PopoverContent align="start" sideOffset={6}>
              {activeIssue && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Wand2 className="h-4 w-4 text-primary" />
                    <span className="text-sm font-semibold capitalize">{activeIssue.kind}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">{activeIssue.message}</p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {activeIssue.suggestions.length === 0 && (
                      <span className="text-xs text-muted-foreground">No suggestions found.</span>
                    )}
                    {activeIssue.suggestions.map((s, i) => (
                      <Button
                        key={`${s}-${i}`}
                        size="sm"
                        variant="secondary"
                        onClick={() => applySuggestion(s)}
                        className="h-7 px-2 text-xs"
                      >
                        {s}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </PopoverContent>
          </Popover>
        </div>
      </CardContent>
    </Card>
  );
}
