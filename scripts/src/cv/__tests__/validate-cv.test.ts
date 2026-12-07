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
  it('adds linkedin and missing typed skills', () => {
    const cv = validateCv('{"summary":"S","skills":[{"category":"Tech","items":["ts"]}]}');
    const out = mergeGivenData(cv, { json: JSON.stringify({ linkedin: ' li/jane ', skills: ['TS', 'Go'] }), careerChangeMode: false });
    expect(out.personal.linkedin).toBe('li/jane');
    expect(out.skills[0]!.items).toEqual(['Go', 'ts']);
    expect(cv.skills[0]!.items).toEqual(['ts']);
  });
});
