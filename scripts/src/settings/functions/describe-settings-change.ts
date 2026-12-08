import { CANDIDATE_FIELD_OPTIONS, CV_RETENTION_OPTIONS, ENTRY_FIELD_OPTIONS, FORM_FIELD_OPTIONS, JOB_SOURCE_OPTIONS } from '../../shared/contracts';
import type { SettingsLog, SettingsSections } from '../types';

type Described = 'entry_data' | 'candidate_data' | 'form_fields' | 'pdf_cv' | 'filter' | 'job_source' | 'create_account' | 'apply';

const used = (options: { value: string; label: string }[], s: Record<string, boolean>) => {
  const on = options.filter((o) => s[o.value]).map((o) => o.label);
  return `Used fields: ${on.length ? on.join(', ') : 'none'}`;
};

/** Log line written when a workflow settings section is saved (same wording as Job Spammer). */
export function describeSettingsChange<K extends Described>(section: K, value: SettingsSections[K], extra = ''): SettingsLog {
  const v = value as SettingsSections[Described];
  switch (section) {
    case 'entry_data':
      return { message: 'Workflow settings saved: Get the entry data', details: used(ENTRY_FIELD_OPTIONS, v as SettingsSections['entry_data']) };
    case 'candidate_data':
      return { message: "Workflow settings saved: Get candidate's data", details: used(CANDIDATE_FIELD_OPTIONS, v as SettingsSections['candidate_data']) };
    case 'form_fields':
      return { message: 'Workflow settings saved: Fill up the forms', details: used(FORM_FIELD_OPTIONS, v as SettingsSections['form_fields']) };
    case 'pdf_cv': {
      const s = v as SettingsSections['pdf_cv'];
      const keep = CV_RETENTION_OPTIONS.find((o) => o.value === s.retention)?.label;
      return { message: 'Workflow settings saved: Generate PDF CV', details: `ID generation: ${s.idGeneration ? 'on' : 'off'}; Keep CVs: ${keep}` };
    }
    case 'filter': {
      const s = v as SettingsSections['filter'];
      const ai = (c: SettingsSections['filter']['aiCheck']) => `model ${c.model || 'AI connectors default'}, web search ${c.webSearch ? 'on' : 'off'}`;
      return {
        message: 'Workflow settings saved: Filter out potential job adverts',
        details: [
          `Collect URLs per company: ${s.maxUrls}`,
          `AI check: ${ai(s.aiCheck)}`,
          `Read each page: ${s.concurrency} at a time, wait ${s.timeoutSec}s`,
          `Decide whether to keep each page: ${ai(s.aiKeep)}`,
          '',
          'AI check prompt:',
          s.aiCheck.prompt,
          '',
          'Decide prompt:',
          s.aiKeep.prompt,
        ].join('\n'),
      };
    }
    case 'job_source': {
      const s = v as SettingsSections['job_source'];
      return { message: 'Workflow settings saved: Where to look', details: JOB_SOURCE_OPTIONS.find((o) => o.value === s.source)?.label ?? s.source };
    }
    case 'create_account': {
      const s = v as SettingsSections['create_account'];
      return {
        message: 'Workflow settings saved: Create an account',
        details: [
          `Enabled: ${s.enabled ? 'yes' : 'no'}`,
          `Email: ${s.email || 'Email Connector address'}`,
          `Password: ${s.generatePassword ? 'unique password generated for each account' : extra || 'fixed password unchanged'}`,
          `Wait for verification email: ${s.codeWaitSec}s`,
        ].join('\n'),
      };
    }
    case 'apply': {
      const s = v as SettingsSections['apply'];
      return {
        message: 'Workflow settings saved: Apply',
        details: `Apply by email when the advert asks for it: ${s.emailApply ? 'on' : 'off'}; SMTP server: ${s.smtpHost ? `${s.smtpHost}:${s.smtpPort}` : 'from the Email Connector provider'}`,
      };
    }
  }
  throw new Error(`No description for section ${section as string}`);
}
