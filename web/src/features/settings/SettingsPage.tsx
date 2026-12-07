import { useState } from 'react';
import { Button, Card, PageHeader, Select, Switch, Tabs, TextArea, TextField } from '@gatecrasher/design';

const TABS = ['Workflow', 'AI connectors', 'Email connector', 'CV', 'Applications'];

export function SettingsPage() {
  const [tab, setTab] = useState(TABS[0]!);
  return (
    <>
      <PageHeader title="Settings" description="How the app finds jobs, generates CVs and applies." actions={<Button variant="primary">Save</Button>} />
      <Tabs tabs={TABS} active={tab} onChange={setTab} />
      {tab === 'Workflow' && <Workflow />}
      {tab === 'AI connectors' && <Ai />}
      {tab === 'Email connector' && <Email />}
      {tab === 'CV' && <Cv />}
      {tab === 'Applications' && <Applications />}
    </>
  );
}

function Workflow() {
  return (
    <div className="gc-stack">
      <Card title="Search Flow" description="How the app collects and checks job adverts on company websites.">
        <div className="gc-stack">
          <Switch label="Collect URLs per company" defaultChecked />
          <TextField label="Links read at the same time" type="number" defaultValue={3} />
          <TextField label="Wait for each page (seconds)" type="number" defaultValue={5} />
          <TextArea label="AI prompt: pick job adverts" />
          <TextArea label="AI prompt: verify job adverts" />
        </div>
      </Card>
      <Card title="Filters">
        <div className="gc-grid-2">
          <TextField label="Include keywords" />
          <TextField label="Exclude keywords" />
        </div>
      </Card>
    </div>
  );
}

function Ai() {
  return (
    <Card title="AI connectors" description="Your API key is used for every AI task in the app." actions={<Button>Add key</Button>}>
      <div className="gc-grid-2">
        <Select label="Provider" options={['OpenAI']} />
        <Select label="Choose the model" options={['Default']} />
        <TextField label="Key name" placeholder="e.g. My OpenAI key" />
        <TextField label="API key" type="password" />
      </div>
    </Card>
  );
}

function Email() {
  return (
    <Card title="Email Connector" description="Link your mailbox so the app can read emails sent to you, such as verification codes.">
      <div className="gc-grid-2">
        <TextField label="Email address" placeholder="you@gmail.com" />
        <TextField label="App password" type="password" />
        <TextField label="IMAP server" placeholder="imap.example.com" />
        <TextField label="Port (SSL/TLS)" type="number" defaultValue={993} />
      </div>
      <div className="gc-row" style={{ marginTop: 16 }}><Button>Test connection</Button><Button variant="primary">Link mailbox</Button></div>
    </Card>
  );
}

function Cv() {
  return (
    <Card title="CV Generation Flow" description="How tailored CVs are written and rendered.">
      <div className="gc-stack">
        <Switch label="Career change mode" />
        <Select label="PDF template" options={['Classic', 'Modern', 'Compact']} />
        <TextArea label="AI prompt" />
      </div>
    </Card>
  );
}

function Applications() {
  return (
    <Card title="Application Flow" description="How the app fills in and submits applications.">
      <div className="gc-stack">
        <Switch label="Create accounts automatically" />
        <Switch label="Wait for the verification email" defaultChecked />
        <TextArea label="Default answers for form fields" />
      </div>
    </Card>
  );
}
