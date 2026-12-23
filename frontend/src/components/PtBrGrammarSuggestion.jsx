import { useEffect, useState } from 'react';
import { getPtBrGrammarSuggestion } from '../utils/ptBrAutoCorrect';
import { getPtBrSpellingSuggestion } from '../utils/ptBrSpellcheck';

export default function PtBrGrammarSuggestion({ text, onApply }) {
  const [spellingSuggestion, setSpellingSuggestion] = useState(null);
  const grammarSuggestion = getPtBrGrammarSuggestion(text);

  useEffect(() => {
    let active = true;
    setSpellingSuggestion(null);
    if (!String(text || '').trim()) return () => { active = false; };
    const timer = setTimeout(() => {
      getPtBrSpellingSuggestion(text)
        .then((suggestion) => { if (active) setSpellingSuggestion(suggestion); })
        .catch(() => { if (active) setSpellingSuggestion(null); });
    }, 500);
    return () => { active = false; clearTimeout(timer); };
  }, [text]);

  const suggestions = [grammarSuggestion, spellingSuggestion]
    .filter((suggestion, index, all) => suggestion && suggestion.text !== text && all.findIndex((item) => item?.text === suggestion.text) === index);
  if (!suggestions.length) return null;
  return <div className="mt-2 space-y-2">
    {suggestions.map((suggestion) => <div key={suggestion.reason} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 dark:border-amber-900 dark:bg-amber-950/30">
      <p className="min-w-0 flex-1 text-xs text-amber-950 dark:text-amber-100"><b>{suggestion.reason}:</b> {suggestion.text}</p>
      <button type="button" onClick={() => onApply(suggestion.text)} className="shrink-0 rounded-md border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-100 dark:hover:bg-amber-950">Aplicar sugestão</button>
    </div>)}
  </div>;
}
