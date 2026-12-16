// Admin → Extension: every setting of the Gatecrasher Chrome extension (activation, auto-detection, the script's label
// dictionary, sensitive questions, the AI prompt for the rest and its token price). Applies to every user.
import { Card, PageHeader } from '@gatecrasher/design';
import { DEFAULT_EXTENSION_SYNONYMS, type ExtensionSettings, type ProfileKey } from '@gatecrasher/scripts/contracts';
import { AiPromptFields, Loading, NumberField, SaveRow, Section, Tick, WordsArea, useAiModels, useStep } from './StepForms';
import { ScriptsPanel } from './StepPanels';

const PLACEHOLDERS = [
  { key: '{CANDIDATE}', from: "The user's Extension tab answers and Personal Information" },
  { key: '{CV}', from: "The text of the user's uploaded CV" },
  { key: '{PAGE}', from: 'The text of the application page (job advert and form)' },
  { key: '{FIELDS}', from: 'The fields the script could not fill (id, question, type, options)' },
];

const humanize = (k: string) => k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function AdminExtensionPage() {
  const s = useStep<ExtensionSettings>('extension');
  const ai = useAiModels();
  const v = s.value;
  return (
    <div className="gc-stack">
      <PageHeader title="Extension" description="The Gatecrasher Chrome extension: fills application forms by script first, AI for the rest." />
      {!v ? <Loading error={s.error} /> : (
        <>
          <Card>
            <Section title="Activation" intro="Users start a fill with the toolbar icon or the keyboard shortcut (Alt+Shift+F; users can change it at chrome://extensions/shortcuts).">
              <ul className="admin-ticks">
                <Tick label="Extension on" hint="Off: the extension tells users it is switched off and fills nothing" checked={v.enabled} onChange={(enabled) => s.setValue({ ...v, enabled })} />
                <Tick label="Auto-detect application forms" hint="Shows a floating “Autofill with Gatecrasher” button on pages that look like an application form (users can turn it off in the extension)" checked={v.autoDetect} onChange={(autoDetect) => s.setValue({ ...v, autoDetect })} />
              </ul>
              <NumberField
                label="Detection threshold"
                hint="Score: CV upload +3, email +2, phone +2, name +2, location +1, Apply / Submit button +2, apply words in the address +1. The button shows at this score."
                value={v.detectThreshold}
                min={1}
                max={20}
                onChange={(detectThreshold) => s.setValue({ ...v, detectThreshold })}
              />
            </Section>
          </Card>
          <Card>
            <Section title="Apply words" intro="Words in the page address that point to an application form (one per line).">
              <WordsArea value={v.applyWords} onChange={(applyWords) => s.setValue({ ...v, applyWords })} />
            </Section>
          </Card>
          <Card>
            <Section title="Script dictionary" intro="Label words for each saved answer, one per line. The script fills a field when its label has one of them (the longest phrase wins); long questions only match phrases of 2+ words.">
              <div className="gc-grid-2">
                {(Object.keys(DEFAULT_EXTENSION_SYNONYMS) as ProfileKey[]).map((k) => (
                  <div key={k} className="gc-field">
                    <label>{humanize(k)}</label>
                    <WordsArea value={v.synonyms[k]} onChange={(list) => s.setValue({ ...v, synonyms: { ...v.synonyms, [k]: list } })} rows={3} />
                  </div>
                ))}
              </div>
            </Section>
          </Card>
          <Card>
            <Section title="Sensitive questions" intro="A field whose label has one of these words and no saved answer is outlined in red for the user and never sent to the AI.">
              <WordsArea value={v.sensitiveWords} onChange={(sensitiveWords) => s.setValue({ ...v, sensitiveWords })} rows={6} />
            </Section>
          </Card>
          <Card>
            <AiPromptFields
              title="AI prompt: the fields the script could not fill"
              intro="One call per page. The AI answers each field or says the user must answer it."
              value={v.answer}
              onChange={(answer) => s.setValue({ ...v, answer })}
              placeholders={PLACEHOLDERS}
              {...ai}
            />
            <NumberField label="Tokens per AI fill" hint="Charged from the user's tokens each time the AI fills a page (0 = free)." value={v.tokensPerAiFill} min={0} max={100} onChange={(tokensPerAiFill) => s.setValue({ ...v, tokensPerAiFill })} />
          </Card>
          <Card>
            <Section title="Free plan limit" intro="Applications a Free user can submit with the extension each calendar month. Pro is unlimited. Shown on the website wherever the text says {limit}." />
            <NumberField label="Free applications per month" hint="Counted when the user submits a form the extension filled." value={v.freeMonthlySubmits} min={0} max={100000} onChange={(freeMonthlySubmits) => s.setValue({ ...v, freeMonthlySubmits })} />
          </Card>
          <SaveRow dirty={!same(v, s.saved)} busy={s.busy} error={s.error} onSave={() => void s.save(v)} onCancel={s.cancel} />
          <Card>
            <Section title="Scripts" intro="The code the extension runs." />
            <ScriptsPanel step="extension" />
          </Card>
        </>
      )}
    </div>
  );
}
