// Settings → Workflow: the 3 phases (Job Search, CV Generation, Application) with their settings and step flow.
// Each step has a settings button that opens its pop-up. Ported from Job Spammer WorkflowSettings.tsx.
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button, EmptyState, Modal, PageHeader } from '@gatecrasher/design';
import { JOB_SOURCE_OPTIONS, searchProcessLabel, type JobSource } from '@gatecrasher/scripts/contracts';
import { api, type WorkflowSettingsBundle } from '../../../lib/api';
import { useAiConnector } from '../hooks/useAiConnector';
import { Checkbox, Hint, OptionSelect } from './common';
import { CandidateDataForm, CreateAccountForm, EntryDataForm, FilterForm, FormFieldsForm, PdfCvForm, TextSettingForm } from './StepForms';

const ENTRY_DATA_STEP = 'Get the entry data';
const JOB_SOURCES_STEP = 'Identify job sources';
const AGENCY_SOURCES_STEP = 'Identify recruitment agencies';
const WEB_SEARCH_STEP = 'Run web search query';
const CANDIDATE_DATA_STEP = "Get candidate's data";
const CUSTOMISE_CV_STEP = 'Customise the CV';
const FILL_FORMS_STEP = 'Fill up the forms';
const CREATE_ACCOUNT_STEP = 'Create an account';
const PDF_CV_STEP = 'Generate PDF customised CV and prepare it for the application process';
const SCRIPTED_ENTRY_DATA_STEP = 'Get Entry Data';
const SCRIPTED_JOB_SOURCES_STEP = 'Identify job sources (AI)';
const SCRIPTED_AGENCY_SOURCES_STEP = 'Identify recruitment agencies (AI)';
const SCRIPTED_FILTER_STEP = 'Filter out potential job adverts';
const SCRIPTED_VERIFY_STEP = 'Verify them (AI)';

const searchSteps = (sourcesStep: string) => [
  ENTRY_DATA_STEP,
  sourcesStep,
  WEB_SEARCH_STEP,
  'Analyse the search results and identify advertised job adverts',
  'Save the job advert pages found and proved relevant',
];
const scriptedSearchSteps = (sourcesStep: string) => [SCRIPTED_ENTRY_DATA_STEP, sourcesStep, SCRIPTED_FILTER_STEP, SCRIPTED_VERIFY_STEP, 'Save the job advert pages'];
const DATABASE_SEARCH_STEPS = [
  ENTRY_DATA_STEP,
  'Get the Database data (non-frozen entries of the "Where to look" type)',
  'Filter out unsuitable jobs: job title, location, seniority, job type (script only, no AI)',
  'Verify the job is live (the page opens in the Browser tab with no errors)',
];
const CV_STEPS = [CANDIDATE_DATA_STEP, 'Get the job description text', CUSTOMISE_CV_STEP, PDF_CV_STEP];
const APPLY_STEPS = ['Click the Apply button', CREATE_ACCOUNT_STEP, FILL_FORMS_STEP, 'Upload CV file', 'Finish application process'];

function Phase({ index, title, children }: { index: number; title: string; children: ReactNode }) {
  return (
    <section className="gc-card">
      <h2 className="gc-phase-title"><span className="gc-step-num gc-step-num--solid">{index}</span>{title}</h2>
      <div className="gc-stack">{children}</div>
    </section>
  );
}

function SubBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="gc-substep">
      <h3 className="gc-eyebrow">{title}</h3>
      {children}
    </div>
  );
}

function StepList({ steps, onOpen }: { steps: string[]; onOpen: (step: string) => void }) {
  return (
    <ol className="gc-step-list">
      {steps.map((s, i) => (
        <li key={s}>
          <span className="gc-step-num">{i + 1}</span>
          <span className="gc-step-list__name">{s}</span>
          <button type="button" className="gc-icon-btn" onClick={() => onOpen(s)} aria-label={`Settings: ${s}`} title="Step settings">⚙</button>
        </li>
      ))}
    </ol>
  );
}

export function WorkflowSettings() {
  const [settings, setSettings] = useState<WorkflowSettingsBundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openStep, setOpenStep] = useState<string | null>(null);
  const [cvEnabled, setCvEnabled] = useState(true);
  const [mailbox, setMailbox] = useState('');
  const [ai] = useAiConnector();

  useEffect(() => {
    api.settings.workflow().then(setSettings, (e: Error) => setError(e.message));
    api.settings.email().then((i) => setMailbox(i.hasPassword ? i.email : ''), () => undefined);
  }, []);

  const header = <PageHeader title="Workflow" description="How the app finds jobs, generates CVs and applies." actions={<Link to=".."><Button>Back</Button></Link>} />;
  if (!settings) return <>{header}<EmptyState>{error ?? 'Loading…'}</EmptyState></>;

  const s = settings;
  const onSaved = (patch: Partial<WorkflowSettingsBundle>) => {
    setSettings({ ...s, ...patch });
    setOpenStep(null);
  };
  const changeSource = async (source: JobSource) => {
    setSettings({ ...s, jobSource: source });
    setSettings({ ...s, jobSource: await api.settings.saveJobSource(source) });
  };
  const agencies = s.jobSource === 'agencies';
  const searchFlow =
    s.searchProcess === 'database'
      ? DATABASE_SEARCH_STEPS
      : s.searchProcess === 'scripted'
        ? scriptedSearchSteps(agencies ? SCRIPTED_AGENCY_SOURCES_STEP : SCRIPTED_JOB_SOURCES_STEP)
        : searchSteps(agencies ? AGENCY_SOURCES_STEP : JOB_SOURCES_STEP);

  const props = { settings: s, onSaved, ai };
  const body = (step: string): ReactNode => {
    switch (step) {
      case ENTRY_DATA_STEP:
      case SCRIPTED_ENTRY_DATA_STEP:
        return <EntryDataForm {...props} />;
      case CANDIDATE_DATA_STEP:
        return <CandidateDataForm {...props} />;
      case CREATE_ACCOUNT_STEP:
        return <CreateAccountForm {...props} mailbox={mailbox} />;
      case FILL_FORMS_STEP:
        return <FormFieldsForm {...props} />;
      case PDF_CV_STEP:
        return <PdfCvForm {...props} />;
      case SCRIPTED_FILTER_STEP:
        return <FilterForm {...props} />;
      case CUSTOMISE_CV_STEP:
        return (
          <TextSettingForm
            {...props}
            setting="customiseCvPrompt"
            label="AI prompt"
            rows={18}
            hint="Prompt the AI uses to write a 1-2 page CV for each job. Filled in automatically: {JOB_DESCRIPTION} from 'Get the job description text', {CANDIDATE_DATA} = CV tab fields ticked in 'Get candidate's data', {CAREER_CHANGE_MODE} from the CV tab, {TODAY} = today's date."
          />
        );
      case WEB_SEARCH_STEP:
        return (
          <TextSettingForm
            {...props}
            setting="jobLinksPrompt"
            label="AI prompt: pick job adverts"
            rows={10}
            hint="The app opens each company's careers pages (up to 25), keeps only the links and sends them here as {LINKS}. {COMPANY_NAME} and the Dashboard {X} values are filled in too."
          />
        );
      case SCRIPTED_VERIFY_STEP:
        return (
          <TextSettingForm
            {...props}
            setting="verifyJobsPrompt"
            aiOptions
            label="AI prompt: verify job adverts"
            rows={12}
            hint="Sent once per company with only the pages the filter kept, as {PAGES} (URL, page title, short text). {COMPANY_NAME} and the Dashboard {X} values are filled in too."
          />
        );
      case AGENCY_SOURCES_STEP:
      case SCRIPTED_AGENCY_SOURCES_STEP:
        return (
          <TextSettingForm
            {...props}
            setting="agencySourcesPrompt"
            aiOptions
            label="AI prompt"
            rows={12}
            hint="Prompt the AI uses to pick the recruitment agencies to search (their own websites only). {X} placeholders are filled from the Dashboard; {COMPANY_COUNT} is the number of agencies."
          />
        );
      case JOB_SOURCES_STEP:
      case SCRIPTED_JOB_SOURCES_STEP:
        return (
          <TextSettingForm
            {...props}
            setting="jobSourcesPrompt"
            label="AI prompt"
            rows={10}
            hint="Prompt the AI uses to pick the companies to search. {X} placeholders are filled from the Dashboard; {COMPANY_COUNT} is the number of companies."
          />
        );
      default:
        return <p className="gc-muted">No settings yet.</p>;
    }
  };

  return (
    <>
      {header}
      <div className="gc-stack" style={{ gap: 24 }}>
        <Phase index={1} title="Job Search">
          <SubBlock title="Settings">
            <div className="gc-stack">
              <OptionSelect label="Where to look" value={s.jobSource} options={JOB_SOURCE_OPTIONS} onChange={(v) => void changeSource(v)} />
              <TextSettingForm {...props} onSaved={(p) => setSettings({ ...s, ...p })} setting="searchQuery" label="Google search query" rows={4} code />
              <div className="gc-field">
                <label>Job Search Process</label>
                <div className="gc-readonly">{searchProcessLabel(s.searchProcess)}</div>
                <Hint>Change it on the Dashboard.</Hint>
              </div>
            </div>
          </SubBlock>
          <SubBlock title="Search Flow">
            <StepList steps={searchFlow} onOpen={setOpenStep} />
          </SubBlock>
        </Phase>

        <Phase index={2} title="CV Generation">
          <SubBlock title="Settings">
            <Checkbox label="Enable CV generation tool" checked={cvEnabled} onChange={setCvEnabled} />
          </SubBlock>
          <SubBlock title="CV Generation Flow">
            <StepList steps={CV_STEPS} onOpen={setOpenStep} />
          </SubBlock>
        </Phase>

        <Phase index={3} title="Application Process">
          <SubBlock title="Settings">
            <p className="gc-muted" style={{ margin: 0 }}>No settings yet.</p>
          </SubBlock>
          <SubBlock title="Application Flow">
            <StepList steps={APPLY_STEPS} onOpen={setOpenStep} />
          </SubBlock>
        </Phase>
      </div>

      {openStep && <Modal title={openStep} onClose={() => setOpenStep(null)} wide={openStep === SCRIPTED_FILTER_STEP || openStep === FILL_FORMS_STEP || openStep === CUSTOMISE_CV_STEP}>{body(openStep)}</Modal>}
    </>
  );
}
