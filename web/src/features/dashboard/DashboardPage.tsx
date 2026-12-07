import { Button, Card, Chip, PageHeader, Select, Stat, TextField } from '@gatecrasher/design';

export function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Tell the app what to look for, then press Start."
        actions={<><Button>Pause</Button><Button variant="danger">Stop</Button><Button variant="primary">Start</Button></>}
      />
      <div className="gc-stack">
        <Card title="Job Search" description="What roles to look for and where.">
          <div className="gc-grid-2">
            <TextField label="Job title" placeholder="e.g. Frontend Developer" />
            <TextField label="Location" placeholder="e.g. London, UK" />
            <Select label="Job type" options={['Any', 'Full-time', 'Part-time', 'Contract', 'Internship']} />
            <Select label="Seniority level" options={['Any', 'Junior', 'Mid', 'Senior', 'Lead']} />
            <TextField label="Business sector" placeholder="e.g. Hospitality, Engineering, Oil and Gas" />
            <TextField label="Number of companies" type="number" defaultValue={10} />
          </div>
          <div className="gc-row" style={{ marginTop: 16 }}>
            <span style={{ color: 'var(--muted)' }}>Suggested titles:</span>
            <Chip>Frontend Engineer</Chip><Chip>React Developer</Chip><Chip>UI Engineer</Chip>
            <Button variant="ghost">Let AI generate this</Button>
          </div>
        </Card>

        <Card title="Workflow" description="Current run status.">
          <div className="gc-grid">
            <Stat label="Companies with jobs" value="0" />
            <Stat label="Job adverts" value="0" />
            <Stat label="Successful" value="0" />
            <Stat label="Unsuccessful" value="0" />
            <Stat label="Not processed" value="0" />
            <Stat label="Errors" value="0" />
          </div>
        </Card>

        <Card title="Last workflow report" actions={<Button>Download report</Button>}>
          <p style={{ color: 'var(--muted)', margin: 0 }}>No companies or job adverts in this run.</p>
        </Card>
      </div>
    </>
  );
}
