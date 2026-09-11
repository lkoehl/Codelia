// Mini-Syntaxhervorhebung für die Python-Vorschau.
// Bewusst ohne Abhängigkeit — wird später durch einen echten Editor ersetzt.

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
};

function escapeHtml(s: string): string {
  return s.replace(/[&<>]/g, (c) => ESCAPES[c]);
}

const TOKEN =
  /(#[^\n]*)|('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*")|\b(from|import|while|if|elif|else|for|in|not|and|or|True|False|None|def|pass|break|continue|return)\b/g;

export function highlightPython(code: string): string {
  return escapeHtml(code).replace(TOKEN, (match, comment, str, keyword) => {
    if (comment) return `<span class="tok-comment">${comment}</span>`;
    if (str) return `<span class="tok-string">${str}</span>`;
    if (keyword) return `<span class="tok-keyword">${keyword}</span>`;
    return match;
  });
}
