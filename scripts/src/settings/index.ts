// Public API of the settings module. Import only from here.
export { resolveSection, isSettingsSection } from './functions/resolve-section';
export { resolveAdmin, isAdminStep, cleanBoards, validBoardUrl } from './functions/resolve-admin';
export { describeSettingsChange } from './functions/describe-settings-change';
export { DEFAULTS, ADMIN_DEFAULTS, EMPTY_EXPERIENCE, CODE_WAIT_MIN, CODE_WAIT_MAX, MAX_PAGES_MIN, MAX_PAGES_MAX } from './defaults';
export type * from './types';
