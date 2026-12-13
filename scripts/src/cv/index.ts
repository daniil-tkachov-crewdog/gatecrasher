// Public API of the CV module (candidate data, AI customisation, PDF, storage). Import only from here.
export { loadCandidateProfile, cvContact } from './functions/load-candidate-profile';
export { extractCvText } from './functions/extract-cv-text';
export { buildCvPrompt, mergeGivenData, CV_FORMAT } from './functions/tailor-cv';
export { validateCv } from './functions/validate-cv';
export { renderCvPdf, cvToHtml } from './functions/render-cv-pdf';
export { SAMPLE_CV } from './styles/cv-html';
export { saveCv, cvFileName, CV_MAX_AGE_MS } from './functions/save-cv';
export { purgeExpiredCvs, removeCvAfterApplication } from './functions/purge-cvs';
export { generateCv } from './functions/generate-cv';
export type * from './types';
