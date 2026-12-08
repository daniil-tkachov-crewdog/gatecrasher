import { describe, expect, it } from 'vitest';
import { DEFAULTS, describeSettingsChange } from '../index';

describe('describeSettingsChange', () => {
  it('lists used fields', () => {
    const d = describeSettingsChange('entry_data', { ...DEFAULTS.entry_data, location: false });
    expect(d.message).toBe('Workflow settings saved: Get the entry data');
    expect(d.details).not.toContain('Location');
    expect(d.details).toContain('Job title');
  });

  it('describes create account without the password', () => {
    expect(describeSettingsChange('create_account', DEFAULTS.create_account, 'new password stored').details).toBe(
      'Enabled: yes\nEmail: Email Connector address\nPassword: new password stored\nWait for verification email: 120s',
    );
  });
});
