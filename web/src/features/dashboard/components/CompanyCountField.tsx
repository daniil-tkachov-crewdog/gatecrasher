// Number of companies (or agencies) the AI should find ("Identify job sources"), with a "?" tip on the recommended amount.
// Ported from Job Spammer ui/features/dashboard/CompanyCountField.tsx.
import { fill, useLabels } from '../../../lib/ui';

const MIN = 1;
const MAX = 100;


interface Props {
  value: number;
  onChange: (value: number) => void;
  one: string;
  many: string;
}

export function CompanyCountField({ value, onChange, one, many }: Props) {
  const L = useLabels('dashboard');
  const tip = fill(L.countTip, { who: one === 'company' ? 'employers' : many });
  return (
    <div className="gc-field">
      <label htmlFor="company-count">
        {fill(L.countLabel, { many })} <span className="gc-required">*</span>{' '}
        <span className="gc-tip" tabIndex={0} aria-label={tip}>?<span role="tooltip" className="gc-tip__text">{tip}</span></span>
      </label>
      <input
        id="company-count"
        className="gc-input"
        type="number"
        min={MIN}
        max={MAX}
        value={value || ''}
        onChange={(e) => onChange(Math.min(MAX, Math.max(0, Math.floor(Number(e.target.value) || 0))))}
      />
    </div>
  );
}
