// Number of companies (or agencies) the AI should find ("Identify job sources"), with a "?" tip on the recommended amount.
// Ported from Job Spammer ui/features/dashboard/CompanyCountField.tsx.
const MIN = 1;
const MAX = 100;

const tip = (one: string, many: string) =>
  `Recommended: 10–20. Fewer than 10 can miss good ${one === 'company' ? 'employers' : many}; more than 25 adds weaker matches and higher AI cost.`;

interface Props {
  value: number;
  onChange: (value: number) => void;
  one: string;
  many: string;
}

export function CompanyCountField({ value, onChange, one, many }: Props) {
  return (
    <div className="gc-field">
      <label htmlFor="company-count">
        Number of {many} <span className="gc-required">*</span>{' '}
        <span className="gc-tip" tabIndex={0} aria-label={tip(one, many)}>?<span role="tooltip" className="gc-tip__text">{tip(one, many)}</span></span>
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
