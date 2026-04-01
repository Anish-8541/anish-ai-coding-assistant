import { useState, useCallback } from "react";
import CodeEditor from "@/components/CodeEditor";
import OutputPanel from "@/components/OutputPanel";
import ActionBar from "@/components/ActionBar";
import { analyzeCode, getSample, runCode, codeNeedsInput, type Action } from "@/lib/codeAnalyzer";

const LANGUAGES = ["javascript", "python", "cpp", "java"];

const Index = () => {
  const [language, setLanguage] = useState("javascript");
  const [code, setCode] = useState(getSample("javascript"));
  const [output, setOutput] = useState("");
  const [suggestion, setSuggestion] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [stdin, setStdin] = useState("");

  const needsInput = codeNeedsInput(code, language);

  const handleLanguageChange = (lang: string) => {
    setLanguage(lang);
    setCode(getSample(lang));
    setOutput("");
    setSuggestion("");
    setStdin("");
  };

  const handleAction = useCallback(
    async (action: Action) => {
      setLoading(true);

      if (action === "run") {
        try {
          const result = await runCode(code, language, stdin);
          setOutput(result);
          setHistory((prev) => [`[RUN]\n${result}`, ...prev].slice(0, 20));
        } catch (err: any) {
          setOutput(`❌ Error: ${err.message}`);
        }
        setLoading(false);
        return;
      }

      setTimeout(() => {
        const result = analyzeCode(code, action, language);
        if (result.output) {
          setOutput(result.output);
          setHistory((prev) => [`[${action.toUpperCase()}]\n${result.output}`, ...prev].slice(0, 20));
        }
        if (result.suggestion) {
          setSuggestion(result.suggestion);
        }
        setLoading(false);
      }, 600);
    },
    [code, language, stdin]
  );

  const handleInsertSuggestion = () => {
    if (suggestion) {
      setCode((prev) => prev + "\n\n" + suggestion);
      setSuggestion("");
    }
  };

  return (
    <div className="min-h-screen flex flex-col p-6 lg:p-8 gap-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <header>
        <p className="text-xs font-bold tracking-[0.2em] text-primary uppercase mb-1">
          AI Coding Assistant
        </p>
        <h1 className="text-2xl lg:text-3xl font-bold text-foreground">
          Copilot + Code Reviewer Workspace
        </h1>
      </header>

      {/* Main content */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_420px] gap-6 min-h-0">
        {/* Left: Editor */}
        <div className="flex flex-col gap-4 min-h-[400px]">
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground font-medium">Language</span>
            <select
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value)}
              className="bg-secondary text-secondary-foreground border border-border rounded-md px-3 py-1.5 text-sm outline-none focus:ring-1 focus:ring-ring"
            >
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {l.charAt(0).toUpperCase() + l.slice(1)}
                </option>
              ))}
            </select>
            <button
              onClick={() => setCode(getSample(language))}
              className="ml-auto text-sm px-3 py-1.5 border border-border rounded-md text-foreground hover:bg-secondary transition-colors"
            >
              Reset Sample
            </button>
          </div>
          <div className="flex-1">
            <CodeEditor code={code} onChange={setCode} language={language} />
          </div>

          {/* Stdin input area */}
          {needsInput && (
            <div className="rounded-lg border border-primary/30 bg-editor p-3">
              <label className="text-xs font-bold tracking-wider text-primary uppercase mb-2 block">
                📥 Program Input (stdin)
              </label>
              <textarea
                value={stdin}
                onChange={(e) => setStdin(e.target.value)}
                placeholder="Enter input values here, one per line (e.g., for cin >> n, type: 5)"
                className="w-full bg-secondary/50 text-foreground font-mono text-sm p-3 rounded-md border border-border resize-none outline-none focus:ring-1 focus:ring-ring min-h-[60px]"
                rows={3}
              />
              <p className="text-xs text-muted-foreground mt-1">
                Provide input values separated by spaces or newlines — these will be fed to your program.
              </p>
            </div>
          )}
        </div>

        {/* Right: Output */}
        <OutputPanel
          output={output}
          suggestion={suggestion}
          onInsertSuggestion={handleInsertSuggestion}
          history={history}
          loading={loading}
        />
      </div>

      {/* Action bar */}
      <ActionBar onAction={handleAction} loading={loading} />
    </div>
  );
};

export default Index;
