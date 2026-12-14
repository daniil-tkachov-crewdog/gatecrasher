// "Suggest job titles" (active once 1+ job titles are entered): asks the AI for 3–5 other names of the same job and
// shows them as chips; clicking a chip adds it. Ported from Job Spammer ui/features/dashboard/JobTitleSuggestions.tsx.
import { useState } from 'react';
import { Button, Icon } from '@gatecrasher/design';
import { api } from '../../../lib/api';
import { useLabels } from '../../../lib/ui';

export function JobTitleSuggestions({ titles, onAdd }: { titles: string[]; onAdd: (title: string) => void }) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const L = useLabels('dashboard');

  const suggest = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await api.workflow.suggestTitles(titles);
      setSuggestions(list);
      if (!list.length) setError(L.noSuggestions);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const have = new Set(titles.map((t) => t.toLowerCase()));
  const shown = suggestions.filter((s) => !have.has(s.toLowerCase()));

  return (
    <div className="gc-row" style={{ flexWrap: 'wrap', gap: 8 }}>
      <Button className="gc-btn--sm" disabled={!titles.length || loading} onClick={() => void suggest()}>
        {loading ? L.thinking : <><Icon name="sparkle" size={16} />{L.suggest}</>}
      </Button>
      {shown.map((s) => (
        <button key={s} type="button" className="gc-suggestion" title={L.addSuggestion} onClick={() => onAdd(s)}>+ {s}</button>
      ))}
      {error && <span className="gc-error-text">{error}</span>}
    </div>
  );
}
