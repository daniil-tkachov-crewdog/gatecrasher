// Contracts of the settings module: every per-user settings section stored in public.user_settings.
import type {
  ApplySettings,
  CVProfile,
  EmailConnectionStatus,
  EmailMessage,
  EmailProvider,
  ExtensionAnswers,
  JobSource,
  PdfCvSettings,
  PersonalInfo,
  SearchCriteria,
} from '../shared/contracts';

/** Stored website account details (Settings → Applications; the fixed password lives in user_secrets). */
export interface CreateAccountStored {
  /** '' = the Email Connector address. */
  email: string;
  generatePassword: boolean;
}

/** Stored email connector state (the password lives in user_secrets). */
export interface EmailConnectorStored {
  provider: EmailProvider;
  email: string;
  host: string;
  port: number;
  status: EmailConnectionStatus;
  message: string;
  lastSyncAt: number | null;
  messages: EmailMessage[];
}

/** Section name in user_settings → its value. Workflow rules and prompts are admin settings (shared/contracts/admin.ts). */
export interface SettingsSections {
  /** Settings → Applications: how long generated CVs are kept. */
  pdf_cv: PdfCvSettings;
  /** Dashboard "Where to look". */
  job_source: { source: JobSource };
  /** Settings → Applications: website account email / password mode. */
  create_account: CreateAccountStored;
  /** Settings → Applications: SMTP server for applying by email. */
  apply: ApplySettings;
  email_connector: EmailConnectorStored;
  dashboard: Partial<SearchCriteria>;
  /** Account → Personal Information. */
  personal_info: PersonalInfo;
  /** CV tab: the candidate's base profile. */
  cv_profile: CVProfile;
  /** Extension tab: answers the Chrome extension fills into application forms. */
  extension_answers: ExtensionAnswers;
}

export type SettingsSection = keyof SettingsSections;

/** A log line describing a settings change. */
export interface SettingsLog {
  message: string;
  details: string;
}
