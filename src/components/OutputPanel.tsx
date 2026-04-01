import { useState } from "react";
import { Loader2 } from "lucide-react";

interface OutputPanelProps {
  output: string;
  suggestion: string;
  onInsertSuggestion: () => void;
  history: string[];
  loading?: boolean;
}

const OutputPanel = ({ output, suggestion, onInsertSuggestion, history, loading }: OutputPanelProps) => {
  const [activeTab, setActiveTab] = useState<"output" | "history">("output");

  return (
    <div className="flex flex-col gap-4 h-full">
      {/* Tabs */}
      <div className="flex gap-1">
        <button
          onClick={() => setActiveTab("output")}
          className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
            activeTab === "output"
              ? "bg-primary text-primary-foreground"
              : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
          }`}
        >
          OUTPUT
        </button>
        <button
          onClick={() => setActiveTab("history")}
          className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
            activeTab === "history"
              ? "bg-primary text-primary-foreground"
              : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
          }`}
        >
          HISTORY
        </button>
      </div>

      {/* Output content */}
      <div className="flex-1 rounded-lg border border-border bg-output p-4 overflow-auto">
        {loading ? (
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
            <span>Running code...</span>
          </div>
        ) : activeTab === "output" ? (
          <div className="text-sm text-secondary-foreground whitespace-pre-wrap font-sans">
            {output || "Run an action to view bugs, fixes, optimized code, explanation, and complexity analysis."}
          </div>
        ) : (
          <div className="text-sm text-secondary-foreground space-y-2">
            {history.length === 0 ? (
              <span className="text-muted-foreground">No history yet.</span>
            ) : (
              history.map((item, i) => (
                <div key={i} className="border-b border-border pb-2 last:border-0 whitespace-pre-wrap">{item}</div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Autocomplete suggestion */}
      <div className="rounded-lg border border-primary/30 bg-suggestion p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold tracking-wider text-primary uppercase">Autocomplete Suggestion</span>
          <button
            onClick={onInsertSuggestion}
            disabled={!suggestion}
            className="text-xs px-3 py-1.5 border border-border rounded-md text-foreground hover:bg-secondary transition-colors disabled:opacity-40"
          >
            Insert Suggestion
          </button>
        </div>
        <div className="text-sm text-muted-foreground font-mono">
          {suggestion || "No suggestion yet."}
        </div>
      </div>
    </div>
  );
};

export default OutputPanel;
