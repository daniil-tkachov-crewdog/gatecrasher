import { describe, expect, it } from 'vitest';
import { mergeGivenData, validateCv } from '../index';

describe('validateCv', () => {
  it('parses JSON wrapped in text and cleans fields', () => {
    const cv = validateCv('Here: {"personal":{"name":" Jane "},"summary":"S","skills":[{"category":"Tech","items":["TS",""]}],"languages":[{"language":""}]}');
    expect(cv.personal.name).toBe('Jane');
    expect(cv.skills[0]!.items).toEqual(['TS']);
    expect(cv.languages).toEqual([]);
  });
  it('rejects empty CVs', () => expect(() => validateCv('{"title":"x"}')).toThrow('no CV content'));
});

describe('mergeGivenData', () => {
  it('adds the LinkedIn link from the CV text', () => {
    const cv = validateCv('{"summary":"S","skills":[{"category":"Tech","items":["ts"]}]}');
    const out = mergeGivenData(cv, { json: 'Jane Doe\nhttps://www.linkedin.com/in/jane', careerChangeMode: false });
    expect(out.personal.linkedin).toBe('https://www.linkedin.com/in/jane');
    expect(cv.personal.linkedin).toBeUndefined();
  });
});
