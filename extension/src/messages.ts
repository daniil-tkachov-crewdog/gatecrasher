// Messages between the content script (every frame) and the background service worker.
import type { ExtensionSettings } from '@gatecrasher/scripts/contracts';
import type { AiField, AiFieldAnswer, Profile } from '@gatecrasher/scripts/extension';

export type ExtConfig = Omit<ExtensionSettings, 'answer'>;

export interface ExtState {
  connected: boolean;
  /** This page is the Gatecrasher website (it may hand the extension a sign-in). */
  isSite: boolean;
  /** Show the floating button: admin auto-detect on, the user's own switch on, extension on and connected. */
  detect: boolean;
  config: ExtConfig | null;
}

export interface CvFile {
  name: string;
  type: string;
  base64: string;
}

export interface FillData {
  profile: Profile;
  cv: CvFile | null;
  config: ExtConfig;
}

/** What one frame did, shown together by the top frame. */
export interface FrameResult {
  script: number;
  ai: number;
  cv: number;
  needYou: string[];
  error?: string;
}

export type ToBackground =
  | { type: 'state' }
  | { type: 'connect'; tokenHash: string; supabaseUrl: string; publishableKey: string; apiBase: string }
  | { type: 'fillData' }
  | { type: 'aiAnswer'; fields: AiField[]; pageText: string }
  | { type: 'frameResult'; result: FrameResult }
  | { type: 'formDetected' }
  | { type: 'fillTab' }
  | { type: 'submitted'; url: string };

export type ToContent =
  | { type: 'fill' }
  | { type: 'showButton' }
  | { type: 'showResult'; result: FrameResult }
  | { type: 'notice'; text: string; link?: string };

/** Background answers: data or { error }. */
export type Reply<T> = T | { error: string };

export const isError = (r: unknown): r is { error: string } => !!r && typeof r === 'object' && typeof (r as { error?: unknown }).error === 'string';

export type { AiField, AiFieldAnswer };
