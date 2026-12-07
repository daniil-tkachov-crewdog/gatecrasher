import { describe, expect, it } from 'vitest';
import { cvFileName, cvToHtml, validateCv } from '../index';

describe('cvToHtml', () => {
  it('escapes AI text and builds the linkedin link', () => {
    const cv = { ...validateCv('{"summary":"<script>x</script>","personal":{"name":"Jane"}}'), personal: { name: 'Jane', phone: '', email: '', location: '', nationality: '', linkedin: 'www.linkedin.com/in/jane/' } };
    const html = cvToHtml(cv);
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('href="https://www.linkedin.com/in/jane/"');
    expect(html).toContain('>linkedin.com/in/jane<');
  });
});

describe('cvFileName', () => {
  it('removes bad characters and adds the id', () => {
    expect(cvFileName('Jane  O:Doe', true, 'ab12')).toBe('Jane-ODoe-ab12.pdf');
    expect(cvFileName('  ', false)).toBe('CV.pdf');
  });
});
