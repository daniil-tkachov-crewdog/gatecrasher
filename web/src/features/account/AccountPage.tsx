import { useState } from 'react';
import { Button, Card, EmptyState, PageHeader, Select, Table, Tabs, TextArea, TextField } from '@gatecrasher/design';

const TABS = ['Personal Information', 'Storage', 'Account'];

export function AccountPage() {
  const [tab, setTab] = useState(TABS[0]!);
  return (
    <>
      <PageHeader title="Account" description="Your details, files and account settings." />
      <Tabs tabs={TABS} active={tab} onChange={setTab} />
      {tab === 'Personal Information' && <PersonalInfo />}
      {tab === 'Storage' && <Storage />}
      {tab === 'Account' && <AccountSettings />}
    </>
  );
}

function PersonalInfo() {
  return (
    <div className="gc-stack">
      <Card title="Personal Information" description="Your base details. The app will tailor a CV to each job from these.">
        <div className="gc-grid-2">
          <TextField label="Name" />
          <TextField label="Email" type="email" />
          <TextField label="Phone number" />
          <TextField label="Location" placeholder="e.g. London, UK" />
          <TextField label="Nationality" />
          <TextField label="LinkedIn profile" placeholder="https://www.linkedin.com/in/your-name" />
        </div>
      </Card>
      <Card title="Experience" actions={<Button>Add experience</Button>}>
        <div className="gc-grid-2">
          <TextField label="Company name" />
          <TextField label="Job title" />
          <TextField label="Years at the company" type="number" />
          <TextField label="What the company does" />
        </div>
        <div style={{ marginTop: 16 }}><TextArea label="Describe your role there" /></div>
      </Card>
      <div className="gc-grid-2">
        <Card title="Education" actions={<Button>Add</Button>}><TextField label="Education" /></Card>
        <Card title="Skills" actions={<Button>Add</Button>}><TextField label="Skill" placeholder="e.g. Project management" /></Card>
        <Card title="Languages" actions={<Button>Add</Button>}><TextField label="Languages" /></Card>
        <Card title="Certificates" actions={<Button>Add</Button>}><TextField label="Certificates" /></Card>
      </div>
      <div className="gc-row"><Button variant="primary">Save</Button></div>
    </div>
  );
}

function Storage() {
  return (
    <div className="gc-stack">
      <Card title="Storage" description="Generated CVs, workflow reports and website accounts.">
        <div style={{ width: 240 }}><Select label="Keep CVs for" options={['7 days', '30 days', '90 days', 'Forever']} /></div>
      </Card>
      <Card title="CV Storage"><Table columns={['CV file', 'Company', 'Created', '']} rows={[]} /><EmptyState>No files yet.</EmptyState></Card>
      <Card title="Reports"><Table columns={['Report file', 'Finished', '']} rows={[]} /><EmptyState>No reports yet.</EmptyState></Card>
      <Card title="Website accounts"><Table columns={['Website', 'Email', 'Created', 'Last used']} rows={[]} /><EmptyState>No accounts yet.</EmptyState></Card>
    </div>
  );
}

function AccountSettings() {
  return (
    <div className="gc-stack">
      <Card title="Login">
        <div className="gc-grid-2">
          <TextField label="Email address" type="email" />
          <TextField label="Account password" type="password" />
        </div>
        <div className="gc-row" style={{ marginTop: 16 }}><Button variant="primary">Update</Button></div>
      </Card>
      <Card title="Danger zone"><Button variant="danger">Delete account</Button></Card>
    </div>
  );
}
