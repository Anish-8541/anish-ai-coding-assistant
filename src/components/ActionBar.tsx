import { Bug, Wrench, BookOpen, Zap, Sparkles, Play } from "lucide-react";
import { Button } from "@/components/ui/button";

type Action = "analyze" | "fix" | "explain" | "optimize" | "autocomplete" | "run";

interface ActionBarProps {
  onAction: (action: Action) => void;
  loading: boolean;
}

const actions: { key: Action; label: string; icon: React.ReactNode; highlight?: boolean }[] = [
  { key: "run", label: "Run", icon: <Play className="w-4 h-4" />, highlight: true },
  { key: "analyze", label: "Analyze", icon: <Bug className="w-4 h-4" /> },
  { key: "fix", label: "Fix", icon: <Wrench className="w-4 h-4" /> },
  { key: "explain", label: "Explain", icon: <BookOpen className="w-4 h-4" /> },
  { key: "optimize", label: "Optimize", icon: <Zap className="w-4 h-4" /> },
  { key: "autocomplete", label: "Autocomplete", icon: <Sparkles className="w-4 h-4" /> },
];

const ActionBar = ({ onAction, loading }: ActionBarProps) => (
  <div className="flex gap-3 flex-wrap">
    {actions.map(({ key, label, icon, highlight }) => (
      <Button
        key={key}
        variant={highlight ? "default" : "action"}
        onClick={() => onAction(key)}
        disabled={loading}
        className="gap-2"
      >
        {icon}
        {label}
      </Button>
    ))}
  </div>
);

export default ActionBar;
