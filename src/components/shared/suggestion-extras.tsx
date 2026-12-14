"use client";

import * as React from "react";
import { Check, Copy, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = React.useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="h-7 gap-1.5 text-xs"
      onClick={() => {
        void navigator.clipboard.writeText(text);
        setDone(true);
        window.setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? (
        <Check className="h-3.5 w-3.5 text-score-good" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
      {done ? "Copiado" : label}
    </Button>
  );
}

export function SuggestionExtras({
  parchePrompt,
}: {
  parchePrompt?: string | null;
}) {
  if (!parchePrompt) return null;
  return (
    <details className="mt-2 rounded-md border bg-muted/30" open>
      <summary className="flex cursor-pointer items-center gap-1.5 px-3 py-2 text-xs font-medium">
        <Sparkles className="h-3.5 w-3.5 text-primary" />
        Parche de system prompt (pegá esto en tu agente)
      </summary>
      <div className="space-y-2 px-3 pb-3">
        <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 font-mono text-[11px] leading-relaxed">
          {parchePrompt}
        </pre>
        <CopyButton text={parchePrompt} label="Copiar parche" />
      </div>
    </details>
  );
}
