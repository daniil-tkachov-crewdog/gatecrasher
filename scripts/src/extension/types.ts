// Contracts of the extension's autofill logic (pure, runs in the browser extension and in tests).
import type { ExtensionAnswers, ProfileKey } from '../shared/contracts';

export type FieldKind = 'text' | 'email' | 'tel' | 'url' | 'number' | 'date' | 'textarea' | 'select' | 'radio' | 'checkbox' | 'file' | 'combobox';

/** One form control as the extension reads it (a radio / checkbox group is one field with options). */
export interface FormFieldInfo {
  /** The extension's own id (data-gc-id on the element). */
  id: string;
  kind: FieldKind;
  label: string;
  /** name + id attributes (camelCase / snake_case split into words by the matcher). */
  hint: string;
  placeholder: string;
  /** The autocomplete attribute. */
  autocomplete: string;
  /** Choices of a select / radio group / checkbox group / open combobox. */
  options: string[];
  required: boolean;
  /** Current value ('' = empty; a select's placeholder option counts as empty). */
  value: string;
}

/** What the script knows about the candidate. */
export interface Profile {
  values: Partial<Record<ProfileKey, string>>;
  custom: ExtensionAnswers['custom'];
}

export type FillDecision =
  /** The script fills it. `value` is an exact option for choice fields; 'true' / 'false' for a single checkbox. */
  | { id: string; by: 'script'; key: ProfileKey | 'custom'; value: string }
  /** The CV file goes into this file input. */
  | { id: string; by: 'cv' }
  /** Only the user can answer it. */
  | { id: string; by: 'user'; reason: string }
  /** Sent to the AI. */
  | { id: string; by: 'ai'; key?: ProfileKey }
  /** Already filled by the site, or nothing to do. */
  | { id: string; by: 'skip' };

/** Page signals for the application-form detector. */
export interface DetectSignals {
  url: string;
  hasFileInput: boolean;
  hasEmail: boolean;
  hasPhone: boolean;
  hasName: boolean;
  hasLocation: boolean;
  /** Text of the visible buttons / submit inputs. */
  buttons: string[];
  /** Number of visible fillable fields. */
  fieldCount: number;
  /** Fields (empty or pre-filled) that a saved answer can fill. */
  matchedFields?: number;
  /** Page title and h1–h3 text ("You are applying for…"). */
  headings?: string;
}
