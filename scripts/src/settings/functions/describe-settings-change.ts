import { CV_RETENTION_OPTIONS, JOB_SOURCE_OPTIONS } from '../../shared/contracts';
import type { SettingsLog, SettingsSections } from '../types';

type Described = 'pdf_cv' | 'job_source' | 'create_account' | 'apply';

/** Log line written when a user settings section is saved. */
export function describeSettingsChange<K extends Described>(section: K, value: SettingsSections[K], extra = ''): SettingsLog {
  const v = value as SettingsSections[Described];
  switch (section) {
    case 'pdf_cv': {
      const s = v as SettingsSections['pdf_cv'];
      return { message: 'Settings saved: Applications — CVs', details: `Keep CVs: ${CV_RETENTION_OPTIONS.find((o) => o.value === s.retention)?.label ?? s.retention}` };
    }
    case 'job_source': {
      const s = v as SettingsSections['job_source'];
      return { message: 'Settings saved: Where to look', details: JOB_SOURCE_OPTIONS.find((o) => o.value === s.source)?.label ?? s.source };
    }
    case 'create_account': {
      const s = v as SettingsSections['create_account'];
      return {
        message: 'Settings saved: Applications — website accounts',
        details: [`Email: ${s.email || 'Email Connector address'}`, `Password: ${s.generatePassword ? 'unique password generated for each account' : extra || 'fixed password unchanged'}`].join('\n'),
      };
    }
    case 'apply': {
      const s = v as SettingsSections['apply'];
      return { message: 'Settings saved: Applications — SMTP server', details: s.smtpHost ? `${s.smtpHost}:${s.smtpPort}` : 'From the Email Connector provider' };
    }
  }
  throw new Error(`No description for section ${section as string}`);
}
