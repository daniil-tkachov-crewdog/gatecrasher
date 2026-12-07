import { Button, Card, Chip, PageHeader, Select, Table } from '@gatecrasher/design';

const SAMPLE = [
  ['12:01:04', 'Job Search', 'Found careers page on acme.com', <Chip tone="success">ok</Chip>],
  ['12:01:09', 'CV Generation', 'Tailored CV for "Frontend Developer"', <Chip tone="success">ok</Chip>],
  ['12:01:15', 'Application', 'Form requires account creation', <Chip tone="warning">action</Chip>],
  ['12:01:20', 'Application', 'Submission failed: timeout', <Chip tone="danger">error</Chip>],
];

export function LogsPage() {
  return (
    <>
      <PageHeader
        title="Logs"
        description="Step-by-step history of searches, matches and applications."
        actions={<><Button>Export</Button><Button variant="danger">Clear</Button></>}
      />
      <Card>
        <div className="gc-row" style={{ marginBottom: 16 }}>
          <div style={{ width: 200 }}><Select label="Step" options={['All', 'Job Search', 'CV Generation', 'Application']} /></div>
          <div style={{ width: 200 }}><Select label="Status" options={['All', 'ok', 'action', 'error']} /></div>
        </div>
        <Table columns={['Time', 'Step', 'Message', 'Status']} rows={SAMPLE} />
      </Card>
    </>
  );
}
