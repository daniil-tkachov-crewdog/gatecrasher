import { describe, expect, it } from 'vitest';
import { DEFAULTS, describeSettingsChange } from '../index';

describe('describeSettingsChange', () => {
  it('describes CV retention', () => {
    const d = describeSettingsChange('pdf_cv', { retention: '7d' });
    expect(d.message).toBe('Settings saved: Applications — CVs');
    expect(d.details).toContain('7');
  });

  it('describes website accounts without the password', () => {
    expect(describeSettingsChange('create_account', DEFAULTS.create_account, 'new password stored').details).toBe(
      'Email: Email Connector address\nPassword: new password stored',
    );
  });

  it('names the job boards source', () => {
    expect(describeSettingsChange('job_source', { source: 'boards' }).details).toBe('Job boards');
  });
});
