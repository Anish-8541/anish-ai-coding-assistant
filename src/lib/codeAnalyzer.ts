export type Action = "analyze" | "fix" | "explain" | "optimize" | "autocomplete" | "run";

const SAMPLES: Record<string, string> = {
  javascript: `function twoSum(nums, target) {
  const seen = {};
  for (let i = 0; i < nums.length; i++) {
    const match = target - nums[i];
    if (seen[match]) {
      return [seen[match], i];
    }
    seen[nums[i]] = i;
  }
  return [];
}`,
  python: `def two_sum(nums, target):
    seen = {}
    for i, num in enumerate(nums):
        match = target - num
        if match in seen:
            return [seen[match], i]
        seen[num] = i
    return []`,
  cpp: `#include <vector>
#include <unordered_map>
using namespace std;

vector<int> twoSum(vector<int>& nums, int target) {
    unordered_map<int, int> seen;
    for (int i = 0; i < nums.size(); i++) {
        int match = target - nums[i];
        if (seen.count(match)) {
            return {seen[match], i};
        }
        seen[nums[i]] = i;
    }
    return {};
}`,
  java: `import java.util.HashMap;

public int[] twoSum(int[] nums, int target) {
    HashMap<Integer, Integer> seen = new HashMap<>();
    for (int i = 0; i < nums.length; i++) {
        int match = target - nums[i];
        if (seen.containsKey(match)) {
            return new int[]{seen.get(match), i};
        }
        seen.put(nums[i], i);
    }
    return new int[]{};
}`,
};

export function getSample(language: string): string {
  return SAMPLES[language] || SAMPLES.javascript;
}

// ---- Generic code analysis helpers ----

function detectLanguage(code: string, selectedLang: string): string {
  return selectedLang;
}

function countLines(code: string): number {
  return code.trim().split("\n").length;
}

function extractFunctions(code: string): string[] {
  const patterns = [
    /function\s+(\w+)/g,
    /def\s+(\w+)/g,
    /(\w+)\s*\([^)]*\)\s*\{/g,
    /(\w+)\s*=\s*\([^)]*\)\s*=>/g,
    /const\s+(\w+)\s*=\s*function/g,
    /public\s+\w+[\[\]]*\s+(\w+)\s*\(/g,
    /private\s+\w+[\[\]]*\s+(\w+)\s*\(/g,
    /void\s+(\w+)\s*\(/g,
    /int\s+(\w+)\s*\(/g,
    /string\s+(\w+)\s*\(/g,
  ];
  const fns = new Set<string>();
  for (const pat of patterns) {
    let m;
    while ((m = pat.exec(code)) !== null) {
      const name = m[1];
      if (!["if", "for", "while", "switch", "catch", "return", "else", "new", "int", "void", "string", "public", "private"].includes(name)) {
        fns.add(name);
      }
    }
  }
  return [...fns];
}

function extractVariables(code: string): string[] {
  const patterns = [
    /(?:const|let|var)\s+(\w+)/g,
    /(\w+)\s*=/g,
  ];
  const vars = new Set<string>();
  for (const pat of patterns) {
    let m;
    while ((m = pat.exec(code)) !== null) {
      const name = m[1];
      if (!["if", "for", "while", "switch", "catch", "return", "else", "function", "const", "let", "var", "class", "import", "from", "true", "false"].includes(name)) {
        vars.add(name);
      }
    }
  }
  return [...vars].slice(0, 15);
}

function detectLoops(code: string): string[] {
  const loops: string[] = [];
  if (/\bfor\s*\(/.test(code) || /\bfor\s+\w+/.test(code)) loops.push("for");
  if (/\bwhile\s*\(/.test(code)) loops.push("while");
  if (/\.forEach\(/.test(code)) loops.push("forEach");
  if (/\.map\(/.test(code)) loops.push("map");
  if (/\.filter\(/.test(code)) loops.push("filter");
  if (/\.reduce\(/.test(code)) loops.push("reduce");
  return loops;
}

function detectSyntaxErrors(code: string, lang: string): string[] {
  const errors: string[] = [];
  const lines = code.split("\n");

  // 1. Check unmatched brackets/braces/parens
  const openStack: { char: string; line: number }[] = [];
  const pairs: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
  const closers: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
  let inString = false;
  let stringChar = "";
  let inLineComment = false;
  let inBlockComment = false;

  for (let ln = 0; ln < lines.length; ln++) {
    const line = lines[ln];
    inLineComment = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      const next = line[i + 1];

      // Handle block comments
      if (inBlockComment) {
        if (ch === "*" && next === "/") { inBlockComment = false; i++; }
        continue;
      }
      if (!inString && ch === "/" && next === "*") { inBlockComment = true; i++; continue; }
      if (!inString && ch === "/" && next === "/") { inLineComment = true; break; }
      if (!inString && ch === "#" && lang === "python") { break; }

      // Handle strings
      if (!inLineComment) {
        if (inString) {
          if (ch === stringChar && line[i - 1] !== "\\") inString = false;
        } else if (ch === '"' || ch === "'" || ch === "`") {
          inString = true;
          stringChar = ch;
        } else if (pairs[ch]) {
          openStack.push({ char: ch, line: ln + 1 });
        } else if (closers[ch]) {
          if (openStack.length === 0) {
            errors.push(`Line ${ln + 1}: Unexpected closing '${ch}' with no matching opening bracket.`);
          } else if (openStack[openStack.length - 1].char !== closers[ch]) {
            const top = openStack[openStack.length - 1];
            errors.push(`Line ${ln + 1}: Mismatched bracket — found '${ch}' but expected '${pairs[top.char]}' (opened at line ${top.line}).`);
            openStack.pop();
          } else {
            openStack.pop();
          }
        }
      }
    }
    // Check unclosed string on same line (not template literals)
    if (inString && stringChar !== "`") {
      errors.push(`Line ${ln + 1}: Unclosed string literal — missing closing '${stringChar}'.`);
      inString = false;
    }
  }

  if (inBlockComment) {
    errors.push("Unclosed block comment `/*` — missing `*/`.");
  }

  for (const open of openStack) {
    errors.push(`Line ${open.line}: Unclosed '${open.char}' — missing matching '${pairs[open.char]}'.`);
  }

  // 2. Language-specific syntax checks per line
  for (let ln = 0; ln < lines.length; ln++) {
    const line = lines[ln].trim();
    if (!line || line.startsWith("//") || line.startsWith("#") || line.startsWith("/*") || line.startsWith("*")) continue;

    // C++ specific
    if (lang === "cpp") {
      // Check cout syntax: must use << not <
      if (/\bcout\s*<(?!<)/.test(line)) {
        errors.push(`Line ${ln + 1}: \`cout\` requires \`<<\` operator, not \`<\`. Use: \`cout << "text";\``);
      }
      if (/\bcin\s*>(?!>)/.test(line)) {
        errors.push(`Line ${ln + 1}: \`cin\` requires \`>>\` operator, not \`>\`. Use: \`cin >> variable;\``);
      }
      // Missing semicolon (heuristic for C++/Java)
      if (line.length > 2 && !line.endsWith(";") && !line.endsWith("{") && !line.endsWith("}") && !line.endsWith(",") && !line.endsWith("\\") && !line.startsWith("#") && !line.startsWith("//") && !/^\s*(if|else|for|while|do|switch|class|struct|namespace|template|public|private|protected|try|catch)\b/.test(line) && !/\)\s*$/.test(line) && !/:\s*$/.test(line)) {
        errors.push(`Line ${ln + 1}: Possibly missing semicolon at end of statement.`);
      }
    }

    // Java specific
    if (lang === "java") {
      if (/System\.out\.print\w*\s*[^(]/.test(line) && !/System\.out\.print\w*\(/.test(line)) {
        errors.push(`Line ${ln + 1}: \`System.out.println\` requires parentheses.`);
      }
      if (line.length > 2 && !line.endsWith(";") && !line.endsWith("{") && !line.endsWith("}") && !line.endsWith(",") && !line.startsWith("//") && !line.startsWith("@") && !/^\s*(if|else|for|while|do|switch|class|interface|enum|try|catch|finally|public|private|protected|import)\b/.test(line) && !/\)\s*$/.test(line)) {
        errors.push(`Line ${ln + 1}: Possibly missing semicolon at end of statement.`);
      }
    }

    // JavaScript specific  
    if (lang === "javascript" || lang === "typescript") {
      if (/\bconsole\.\w+\s*[^(;]/.test(line) && !/\bconsole\.\w+\(/.test(line)) {
        errors.push(`Line ${ln + 1}: \`console\` methods require parentheses — e.g., \`console.log()\`.`);
      }
    }

    // Python specific
    if (lang === "python") {
      if (/\bprint\s+[^(]/.test(line) && !/print\(/.test(line)) {
        errors.push(`Line ${ln + 1}: \`print\` requires parentheses in Python 3 — use \`print()\`.`);
      }
      if (/:\s*$/.test(line)) {
        // valid block opener
      } else if (/^\s*(def|class|if|elif|else|for|while|try|except|finally|with)\b/.test(line) && !/:/.test(line)) {
        errors.push(`Line ${ln + 1}: Missing colon \`:\` at end of block statement.`);
      }
    }
  }

  return errors;
}

function detectPotentialBugs(code: string, lang: string): string[] {
  const bugs: string[] = [];

  // First: run syntax error detection
  const syntaxErrors = detectSyntaxErrors(code, lang);
  if (syntaxErrors.length > 0) {
    bugs.push("🚨 SYNTAX ERRORS DETECTED:");
    bugs.push(...syntaxErrors);
    bugs.push(""); // spacer
  }

  // JS/TS specific
  if (lang === "javascript" || lang === "typescript") {
    if (/==(?!=)/.test(code)) bugs.push("Uses loose equality `==` instead of strict `===`. This can cause type coercion bugs.");
    if (/var\s+/.test(code)) bugs.push("Uses `var` which has function scope. Consider `let` or `const` for block scoping.");
    if (/\[\w+\]\)?\s*\{/.test(code) && !/\.hasOwnProperty|\.has\(|in\s/.test(code)) {
      bugs.push("Object bracket access used for lookup — falsy values (0, '', null) may cause incorrect behavior. Consider using `in` operator or `.has()`.");
    }
    if (/console\.log/.test(code)) bugs.push("Contains `console.log` statements — remove before production.");
    if (/eval\(/.test(code)) bugs.push("⚠️ Uses `eval()` — security risk and performance issue.");
  }

  // Python specific
  if (lang === "python") {
    if (/except:/.test(code) && !/except\s+\w/.test(code)) bugs.push("Bare `except:` catches all exceptions including KeyboardInterrupt. Specify exception types.");
    if (/\bprint\(/.test(code)) bugs.push("Contains `print()` statements — consider using logging module for production.");
    if (/== None/.test(code)) bugs.push("Uses `== None` instead of `is None`.");
    if (/def\s+\w+\(.*=\s*\[/.test(code)) bugs.push("⚠️ Mutable default argument detected (e.g., list). This is shared across calls.");
  }

  // C++ specific
  if (lang === "cpp") {
    if (/new\s+/.test(code) && !/delete/.test(code) && !/unique_ptr|shared_ptr/.test(code)) {
      bugs.push("Memory allocated with `new` but no `delete` or smart pointer found. Potential memory leak.");
    }
    if (/\.size\(\)/.test(code) && /int\s+\w+.*<.*\.size\(\)/.test(code)) {
      bugs.push("Comparing signed `int` with unsigned `.size()` — may cause warnings or unexpected behavior.");
    }
  }

  // General
  if (/TODO|FIXME|HACK|XXX/.test(code)) bugs.push("Contains TODO/FIXME comments — unresolved issues in code.");

  const lines = code.split("\n");
  const nestedDepth = lines.reduce((max, line) => {
    const indent = line.search(/\S/);
    return Math.max(max, indent);
  }, 0);
  if (nestedDepth > 20) bugs.push("Deep nesting detected — consider extracting logic into helper functions.");

  if (!bugs.length) {
    bugs.push("✅ No syntax errors or obvious bugs detected. Code appears correct.");
  }

  return bugs;
}

function estimateComplexity(code: string): { time: string; space: string; explanation: string } {
  const hasNestedLoop = /for.*\n[\s\S]*?for|while.*\n[\s\S]*?while/.test(code);
  const hasLoop = /for|while|\.forEach|\.map|\.filter|\.reduce|\.some|\.every/.test(code);
  const hasRecursion = (() => {
    const fns = extractFunctions(code);
    return fns.some((fn) => {
      const fnRegex = new RegExp(`\\b${fn}\\b`, "g");
      const matches = code.match(fnRegex);
      return matches && matches.length >= 2;
    });
  })();
  const hasSorting = /\.sort\(|sort\(|Arrays\.sort|sorted\(|std::sort/.test(code);
  const hasHashMap = /Map|HashMap|dict|{}|unordered_map|Object\./.test(code);

  if (hasSorting) {
    return { time: "O(n log n)", space: "O(n)", explanation: "Sorting dominates the time complexity." };
  }
  if (hasNestedLoop) {
    return { time: "O(n²)", space: hasHashMap ? "O(n)" : "O(1)", explanation: "Nested loops iterate over the input, leading to quadratic time." };
  }
  if (hasRecursion && !hasLoop) {
    return { time: "O(2^n) or O(n)", space: "O(n)", explanation: "Recursive calls — complexity depends on branching factor and memoization." };
  }
  if (hasLoop) {
    return { time: "O(n)", space: hasHashMap ? "O(n)" : "O(1)", explanation: "Single pass through data with constant-time operations per element." };
  }
  return { time: "O(1)", space: "O(1)", explanation: "No loops or recursion detected — constant time operations." };
}

export function analyzeCode(code: string, action: Action, language: string): { output: string; suggestion: string } {
  const trimmed = code.trim();
  if (!trimmed) {
    return { output: "⚠️ No code provided. Please enter some code to analyze.", suggestion: "" };
  }

  const lineCount = countLines(trimmed);
  const functions = extractFunctions(trimmed);
  const variables = extractVariables(trimmed);
  const loops = detectLoops(trimmed);

  switch (action) {
    case "analyze": {
      const bugs = detectPotentialBugs(trimmed, language);
      return {
        output: `🔍 Bug Detection Report
━━━━━━━━━━━━━━━━━━━━

${bugs.map((b, i) => `${i + 1}. ${b}`).join("\n")}

📊 Code Metrics:
• Lines of code: ${lineCount}
• Functions found: ${functions.length > 0 ? functions.join(", ") : "none detected"}
• Variables: ${variables.length > 0 ? variables.join(", ") : "none detected"}
• Loops used: ${loops.length > 0 ? loops.join(", ") : "none"}
• Cyclomatic complexity: ~${1 + (trimmed.match(/if|else|for|while|case|catch|\?\?|\|\||&&|\?/g) || []).length}`,
        suggestion: "",
      };
    }

    case "fix": {
      const bugs = detectPotentialBugs(trimmed, language);
      let fixedCode = trimmed;
      const changes: string[] = [];

      if (language === "javascript" || language === "typescript") {
        if (/==(?!=)/.test(fixedCode)) {
          fixedCode = fixedCode.replace(/==(?!=)/g, "===");
          changes.push("Replaced `==` with `===` for strict equality");
        }
        if (/!=(?!=)/.test(fixedCode)) {
          fixedCode = fixedCode.replace(/!=(?!=)/g, "!==");
          changes.push("Replaced `!=` with `!==` for strict inequality");
        }
        if (/\bvar\s+/.test(fixedCode)) {
          fixedCode = fixedCode.replace(/\bvar\s+/g, "const ");
          changes.push("Replaced `var` with `const`");
        }
      }

      if (language === "python") {
        if (/== None/.test(fixedCode)) {
          fixedCode = fixedCode.replace(/== None/g, "is None");
          changes.push("Replaced `== None` with `is None`");
        }
        if (/!= None/.test(fixedCode)) {
          fixedCode = fixedCode.replace(/!= None/g, "is not None");
          changes.push("Replaced `!= None` with `is not None`");
        }
      }

      if (changes.length === 0) {
        changes.push("No automatic fixes applied — code looks correct");
      }

      return {
        output: `✅ Code Review & Fix
━━━━━━━━━━━━━━━━━━

🔧 Changes Made:
${changes.map((c) => `• ${c}`).join("\n")}

⚠️ Issues Found:
${bugs.map((b) => `• ${b}`).join("\n")}

📝 Fixed Code:
\`\`\`
${fixedCode}
\`\`\``,
        suggestion: "",
      };
    }

    case "explain": {
      const complexity = estimateComplexity(trimmed);
      return {
        output: `📖 Code Explanation
━━━━━━━━━━━━━━━━━━

📌 Overview:
This ${language} code contains ${lineCount} lines with ${functions.length > 0 ? `function(s): ${functions.join(", ")}` : "inline logic"}.

🔑 Key Components:
${functions.length > 0 ? `• Functions: ${functions.join(", ")}` : "• No named functions detected — code may use anonymous/inline patterns"}
${variables.length > 0 ? `• Variables: ${variables.join(", ")}` : ""}
${loops.length > 0 ? `• Control flow: Uses ${loops.join(", ")} loop(s)` : "• No loops detected — likely sequential or recursive logic"}

📊 How it works:
${trimmed.split("\n").slice(0, 5).map((line, i) => `  ${i + 1}. \`${line.trim()}\``).join("\n")}
${lineCount > 5 ? `  ... (${lineCount - 5} more lines)` : ""}

⏱️ Complexity: Time ${complexity.time}, Space ${complexity.space}
  → ${complexity.explanation}`,
        suggestion: "",
      };
    }

    case "optimize": {
      const complexity = estimateComplexity(trimmed);
      const suggestions: string[] = [];

      if (/\.push\(/.test(trimmed) && /for|while/.test(trimmed)) {
        suggestions.push("Consider pre-allocating arrays or using `.map()` instead of loop + `.push()`");
      }
      if (loops.includes("forEach") || loops.includes("map")) {
        suggestions.push("For large datasets, a traditional `for` loop may be slightly faster than array methods");
      }
      if (/\+\s*=.*string|str\s*\+/i.test(trimmed)) {
        suggestions.push("String concatenation in loops is inefficient — use array `.join()` or template literals");
      }
      if (complexity.time === "O(n²)") {
        suggestions.push("Quadratic complexity detected — consider using a hash map to reduce to O(n)");
      }
      if (/\.indexOf\(|\.includes\(/.test(trimmed) && /for|while/.test(trimmed)) {
        suggestions.push("Using `.indexOf()`/`.includes()` inside a loop creates O(n²) behavior — use a Set for O(1) lookups");
      }
      if (functions.length === 0 && lineCount > 15) {
        suggestions.push("Code is procedural and lengthy — extract reusable logic into named functions");
      }
      if (lineCount > 30) {
        suggestions.push("Function is long — consider breaking it into smaller, focused functions");
      }

      if (suggestions.length === 0) {
        suggestions.push("Code is already reasonably optimized for its purpose");
      }

      return {
        output: `⚡ Optimization Report
━━━━━━━━━━━━━━━━━━━━

📊 Current Complexity:
• Time: ${complexity.time}
• Space: ${complexity.space}
• ${complexity.explanation}

💡 Suggestions:
${suggestions.map((s, i) => `${i + 1}. ${s}`).join("\n")}

🧠 Best Practices:
• Use meaningful variable names
• Add comments for complex logic
• Handle edge cases (empty input, null, etc.)
• ${language === "javascript" ? "Use `const`/`let` over `var`, prefer `===` over `==`" : ""}
• ${language === "python" ? "Use type hints, follow PEP 8 conventions" : ""}
• ${language === "cpp" ? "Use smart pointers, prefer references over pointers" : ""}
• ${language === "java" ? "Use generics, follow naming conventions" : ""}`,
        suggestion: "",
      };
    }

    case "autocomplete": {
      let autoSuggestion = "";

      if (functions.length > 0) {
        const fn = functions[0];
        if (language === "javascript" || language === "typescript") {
          autoSuggestion = `// Test cases for ${fn}\nconsole.log(${fn}(/* add test args */));\n\n// Edge cases\nconsole.log(${fn}(/* empty/null input */));`;
        } else if (language === "python") {
          autoSuggestion = `# Test cases for ${fn}\nprint(${fn}(# add test args))\n\n# Edge cases\nprint(${fn}(# empty/null input))`;
        } else if (language === "cpp") {
          autoSuggestion = `// Test in main()\nint main() {\n    auto result = ${fn}(/* args */);\n    // print result\n    return 0;\n}`;
        } else if (language === "java") {
          autoSuggestion = `// Test in main()\npublic static void main(String[] args) {\n    var result = ${fn}(/* args */);\n    System.out.println(Arrays.toString(result));\n}`;
        }
      } else {
        autoSuggestion = language === "python"
          ? `# Add error handling\ntry:\n    # your code here\n    pass\nexcept Exception as e:\n    print(f"Error: {e}")`
          : `// Add error handling\ntry {\n  // your code here\n} catch (error) {\n  console.error("Error:", error);\n}`;
      }

      return {
        output: "💡 Autocomplete suggestion generated. Click 'Insert Suggestion' to add it to your code.",
        suggestion: autoSuggestion,
      };
    }

    case "run":
      // This is handled separately in runCode()
      return { output: "", suggestion: "" };

    default:
      return { output: "", suggestion: "" };
  }
}

/**
 * Check if the code requires user input (cin, input(), Scanner, etc.)
 */
export function codeNeedsInput(code: string, language: string): boolean {
  if (language === "cpp") return /\bcin\s*>>/.test(code) || /\bgetline\s*\(/.test(code) || /\bscanf\s*\(/.test(code);
  if (language === "python") return /\binput\s*\(/.test(code);
  if (language === "java") return /Scanner|BufferedReader|System\.in/.test(code);
  if (language === "javascript") return /prompt\s*\(/.test(code) || /readline/.test(code);
  return false;
}

const WANDBOX_API = "https://wandbox.org/api/compile.json";

const COMPILER_MAP: Record<string, string> = {
  javascript: "nodejs-20.17.0",
  python: "cpython-3.12.7",
  cpp: "gcc-13.2.0",
  java: "openjdk-jdk-22+36",
};

/**
 * Execute code using the Wandbox API (supports all languages with real compilation + execution).
 * Falls back to browser eval for JavaScript if API fails.
 */
export async function runCode(code: string, language: string, stdin: string = ""): Promise<string> {
  const compiler = COMPILER_MAP[language];

  if (!compiler) {
    return `❌ Language "${language}" is not supported for execution.`;
  }

  try {
    const response = await fetch(WANDBOX_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        compiler,
        stdin,
      }),
    });

    if (!response.ok) {
      throw new Error(`API returned ${response.status}`);
    }

    const data = await response.json();
    const parts: string[] = [];

    if (data.compiler_error) {
      parts.push(`❌ Compile Error:\n${data.compiler_error}`);
    }
    if (data.compiler_output) {
      parts.push(`⚠️ Compiler Output:\n${data.compiler_output}`);
    }
    if (data.program_output) {
      parts.push(data.program_output);
    }
    if (data.program_error) {
      parts.push(`❌ Runtime Error:\n${data.program_error}`);
    }
    if (data.signal) {
      parts.push(`⚠️ Signal: ${data.signal}`);
    }

    if (parts.length === 0) {
      return "▶ Code executed successfully (no output).\n\nTip: Add print/cout statements to see results.";
    }

    return `▶ Execution Output (${language}):\n━━━━━━━━━━━━━━━━━━\n\n${parts.join("\n")}`;
  } catch (err: any) {
    // Fallback for JavaScript — run in browser
    if (language === "javascript") {
      return runJavaScriptLocally(code);
    }
    return `❌ Execution Failed:\n━━━━━━━━━━━━━━━━━━\n\n${err.message}\n\n💡 Tip: Check your internet connection. The code execution API may be temporarily unavailable.`;
  }
}

function runJavaScriptLocally(code: string): string {
  try {
    const logs: string[] = [];
    const fakeConsole = {
      log: (...args: unknown[]) => logs.push(args.map(formatValue).join(" ")),
      error: (...args: unknown[]) => logs.push("Error: " + args.map(formatValue).join(" ")),
      warn: (...args: unknown[]) => logs.push("Warning: " + args.map(formatValue).join(" ")),
      info: (...args: unknown[]) => logs.push(args.map(formatValue).join(" ")),
    };

    const wrappedCode = `(function(console) { "use strict"; ${code} })`;
    const fn = eval(wrappedCode);
    const result = fn(fakeConsole);

    if (logs.length === 0 && result !== undefined) {
      logs.push(formatValue(result));
    }

    return logs.length > 0
      ? `▶ Execution Output:\n━━━━━━━━━━━━━━━━━━\n\n${logs.join("\n")}`
      : "▶ Code executed successfully (no output).\n\nTip: Use console.log() to see output.";
  } catch (err: any) {
    return `❌ Runtime Error:\n━━━━━━━━━━━━━━━━━━\n\n${err.name}: ${err.message}`;
  }
}

function formatValue(val: unknown): string {
  if (val === null) return "null";
  if (val === undefined) return "undefined";
  if (typeof val === "string") return val;
  if (Array.isArray(val)) return "[" + val.map(formatValue).join(", ") + "]";
  if (typeof val === "object") {
    try { return JSON.stringify(val, null, 2); } catch { return String(val); }
  }
  return String(val);
}
