import type { Metadata } from "next";
import "./globals.css";
import { ToastContextProvider } from "@/components/ui/use-toast";

export const metadata: Metadata = {
  title: "Compiler-Inspired Spell Checker",
  description:
    "A spell checker built with a compiler-inspired pipeline: lex → validate → detect → correct.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body>
        <ToastContextProvider>{children}</ToastContextProvider>
      </body>
    </html>
  );
}
