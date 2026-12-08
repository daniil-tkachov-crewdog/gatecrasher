// Contracts of the settings module: every per-user settings section stored in public.user_settings.
import type {
  AiConnectionStatus,
  AiModelSettings,
  ApplySettings,
  CandidateDataSettings,
  CVProfile,
  EmailConnectionStatus,
  EmailMessage,
  EmailProvider,
  EntryDataSettings,
  FilterStepSettings,
  FormFieldsSettings,
  JobSource,
  PdfCvSettings,
  PersonalInfo,
  SearchCriteria,
  WorkflowTextSetting,
} from '../shared/contracts';

/** Stored "Create an account" settings (the password lives in user_secrets). */
export interface CreateAccountStored {
  enabled: boolean;
  /** '' = the Email Connector address. */
  email: string;
  generatePassword: boolean;
  codeWaitSec: number;
}

/** Stored AI connector state (the API key lives in user_secrets). */
export interface AiConnectorStored {
  keyName: string;
  maskedKey: string;
  model: string;
  webSearch: boolean;
  status: AiConnectionStatus;
  message: string;
  models: string[];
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

/** Section name in user_settings → its value. */
export interface SettingsSections {
  entry_data: EntryDataSettings;
  candidate_data: CandidateDataSettings;
  form_fields: FormFieldsSettings;
  pdf_cv: PdfCvSettings;
  filter: FilterStepSettings;
  job_source: { source: JobSource };
  text_settings: Record<WorkflowTextSetting, string>;
  ai_options: Record<WorkflowTextSetting, AiModelSettings>;
  create_account: CreateAccountStored;
  apply: ApplySettings;
  ai_connector: AiConnectorStored;
  email_connector: EmailConnectorStored;
  dashboard: Partial<SearchCriteria>;
  /** Account → Personal Information. */
  personal_info: PersonalInfo;
  /** CV tab: the candidate's base profile. */
  cv_profile: CVProfile;
}

export type SettingsSection = keyof SettingsSections;

/** A log line describing a settings change. */
export interface SettingsLog {
  message: string;
  details: string;
}
