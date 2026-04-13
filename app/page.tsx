import { Dashboard } from "@/components/spell-checker/Dashboard";
import { ThemeToggle } from "@/components/theme-toggle";
import { Code2 } from "lucide-react";

export default function Page() {
  return (
    <main className="min-h-dvh bg-background">
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur">
        <div className="container flex h-14 items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Code2 className="h-4 w-4" />
            </div>
            <div className="leading-tight">
              <h1 className="text-sm font-semibold tracking-tight">
                Compiler-Inspired Spell Checker
              </h1>
              <p className="text-[11px] text-muted-foreground">
                Tokenize. Validate. Detect. Correct.
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <section className="container px-4 py-6">
        <Dashboard />
      </section>

      <footer className="container px-4 pb-8 pt-2 text-center text-[11px] text-muted-foreground">
        Levenshtein-ranked suggestions · client-side dictionary · zero network calls.
      </footer>
    </main>
  );
}
