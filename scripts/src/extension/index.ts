// Public API of the extension module: the Chrome extension's autofill logic (pure, browser-safe). Import only from here.
export type { FieldKind, FormFieldInfo, Profile, FillDecision, DetectSignals } from './types';
export { normalize, hasPhrase, wordOverlap } from './functions/text';
export { matchKey } from './functions/match-key';
export { pickOption } from './functions/pick-option';
export { buildProfile } from './functions/build-profile';
export { planFill, isSensitive, fieldTitle, aiQuestion, cleanLabel } from './functions/plan-fill';
export { detectScore } from './functions/detect';
export { buildAnswerPrompt, cleanAiAnswers, AI_ANSWER_FORMAT, MAX_AI_FIELDS, type AiField, type AiFieldAnswer } from './functions/ai-answer';
