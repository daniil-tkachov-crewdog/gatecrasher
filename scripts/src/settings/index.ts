// Public API of the settings module. Import only from here.
export { resolveSection, isSettingsSection } from './functions/resolve-section';
export { describeSettingsChange } from './functions/describe-settings-change';
export { DEFAULTS, EMPTY_EXPERIENCE, TEXT_SETTINGS, TEXT_SETTING_KEYS, CODE_WAIT_MIN, CODE_WAIT_MAX } from './defaults';
export type * from './types';
