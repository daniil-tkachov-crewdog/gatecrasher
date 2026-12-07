// Dashboard tab: search criteria (job titles — each runs its own workflow, one after another — location, companies,
// job type, seniority, sector, number of companies, job search process, where to look), workflow controls and the
// report of the latest run. Values auto-save. Ported from Job Spammer ui/features/dashboard/DashboardScreen.tsx.
import { useEffect, useRef, useState } from 'react';
import { Card, ChipInput, MultiSelect, PageHeader } from '@gatecrasher/design';
import {
  JOB_SOURCE_OPTIONS,
  JOB_TYPE_OPTIONS,
  SENIORITY_OPTIONS,
  jobSourceWords,
  type JobSource,
  type SearchCriteria,
  type SearchProcess,
} from '@gatecrasher/scripts/contracts';
import { api, type StoredReport } from '../../lib/api';
import { CompanyCountField } from './components/CompanyCountField';
import { JobTitleSuggestions } from './components/JobTitleSuggestions';
import { ReportView } from './components/ReportView';
import { StepLog } from './components/StepLog';
import { WorkflowControls } from './components/WorkflowControls';
import { useWorkflow } from './hooks/useWorkflow';

const EMPTY: SearchCriteria = { jobTitle: '', jobTitles: [], location: '', companies: [], jobTypes: [], seniority: [], sector: '', companyCount: 10, searchProcess: 'ai' };

export function DashboardPage() {
  const [criteria, setCriteria] = useState<SearchCriteria>(EMPTY);
  const [jobSource, setJobSource] = useState<JobSource>('companies');
  const [report, setReport] = useState<StoredReport | null>(null);
  const [loadError, setLoadError] = useState('');
  const { state, error, apply } = useWorkflow();
  const set = <K extends keyof SearchCriteria>(key: K, value: SearchCriteria[K]) => setCriteria((c) => ({ ...c, [key]: value }));

  // Load saved values once, then auto-save in the background (debounced) on every change.
  const loaded = useRef(false);
  useEffect(() => {
    Promise.all([api.workflow.dashboard(), api.settings.workflow()])
      .then(([saved, settings]) => {
        setCriteria({ ...EMPTY, ...saved });
        setJobSource(settings.jobSource);
        loaded.current = true;
      })
      .catch((err: unknown) => setLoadError(err instanceof Error ? err.message : String(err)));
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    const t = setTimeout(() => void api.workflow.saveDashboard(criteria).catch(() => undefined), 500);
    return () => clearTimeout(t);
  }, [criteria]);

  // The latest report: on open and each time a run ends.
  useEffect(() => {
    if (state.status === 'idle') void api.workflow.lastReport().then(setReport, () => undefined);
  }, [state.status, state.current]);

  const w = jobSourceWords(jobSource);
  const setJobTitles = (titles: string[]) => {
    // A job title added while the workflow runs joins the running queue.
    if (state.status !== 'idle') titles.filter((t) => !criteria.jobTitles.includes(t)).forEach((t) => void api.workflow.enqueue(t));
    set('jobTitles', titles);
  };
  const changeSource = (source: JobSource) => {
    setJobSource(source);
    void api.settings.saveJobSource(source).catch(() => undefined);
  };

  const isValid = criteria.jobTitles.length > 0 && criteria.location.trim() !== '' && criteria.companyCount >= 1;

  return (
    <>
      <PageHeader title="Dashboard" description="Tell the app what to look for, then press Start." />
      {(loadError || error) && <div className="gc-alert gc-alert--danger" style={{ marginBottom: 16 }}>{loadError || error}</div>}
      <div className="gc-stack">
        <Card>
          <div className="gc-stack">
            <div className="gc-stack" style={{ gap: 8 }}>
              <ChipInput label="Job title" required values={criteria.jobTitles} onChange={setJobTitles} placeholder="e.g. Frontend Developer" />
              <JobTitleSuggestions titles={criteria.jobTitles} onAdd={(t) => setJobTitles([...criteria.jobTitles, t])} />
            </div>
            <div className="gc-grid-2">
              <div className="gc-field">
                <label htmlFor="location">Location <span className="gc-required">*</span></label>
                <input id="location" className="gc-input" value={criteria.location} onChange={(e) => set('location', e.target.value)} placeholder="e.g. London, UK" />
              </div>
            </div>
            <ChipInput label={`${w.One} name`} values={criteria.companies} onChange={(v) => set('companies', v)} placeholder={jobSource === 'agencies' ? 'e.g. Hays' : 'e.g. Google'} />
            <div className="gc-grid-2">
              <CompanyCountField value={criteria.companyCount} onChange={(v) => set('companyCount', v)} one={w.one} many={w.many} />
              <div className="gc-field">
                <label htmlFor="sector">Business sector</label>
                <input id="sector" className="gc-input" value={criteria.sector} onChange={(e) => set('sector', e.target.value)} placeholder="e.g. Hospitality, Engineering, Oil and Gas" />
              </div>
            </div>
            <div className="gc-grid-2">
              <MultiSelect label="Job type" options={JOB_TYPE_OPTIONS} value={criteria.jobTypes} onChange={(v) => set('jobTypes', v)} />
              <MultiSelect label="Seniority level" options={SENIORITY_OPTIONS} value={criteria.seniority} onChange={(v) => set('seniority', v)} />
            </div>
            <div className="gc-grid-2">
              <div className="gc-field">
                <label htmlFor="process">Job Search Process</label>
                <select id="process" className="gc-select" value={criteria.searchProcess} onChange={(e) => set('searchProcess', e.target.value as SearchProcess)}>
                  <option value="ai">Web Search</option>
                  <option value="database">Database Search</option>
                </select>
              </div>
              <div className="gc-field">
                <label htmlFor="source">Where to look</label>
                <select id="source" className="gc-select" value={jobSource} onChange={(e) => changeSource(e.target.value as JobSource)}>
                  {JOB_SOURCE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
            </div>
          </div>
        </Card>

        <WorkflowControls
          state={state}
          canStart={isValid && loaded.current}
          onStart={() => void apply(api.workflow.start(criteria))}
          onPause={() => void apply(api.workflow.pause())}
          onResume={() => void apply(api.workflow.resume())}
          onStop={() => void apply(api.workflow.stop())}
        />

        {state.status !== 'idle' ? (
          <Card>
            <StepLog />
          </Card>
        ) : report && (
          <Card>
            <ReportView report={report} title="Latest workflow report" />
          </Card>
        )}
      </div>
    </>
  );
}
