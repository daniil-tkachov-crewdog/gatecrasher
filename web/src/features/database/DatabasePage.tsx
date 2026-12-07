import { Button, Card, Chip, PageHeader, Select, Table, TextField } from '@gatecrasher/design';

const ROWS = [
  ['Acme Ltd', 'acme.com', 'acme.com/careers', <Chip>Career page</Chip>, '2026-12-01', <Button variant="ghost">Remove</Button>],
];

export function DatabasePage() {
  return (
    <>
      <PageHeader
        title="Database"
        description="Verified websites where the app looks for jobs."
        actions={<><Button>Upload a file</Button><Button variant="primary">Add company</Button></>}
      />
      <div className="gc-stack">
        <Card title="Add to database">
          <div className="gc-grid">
            <TextField label="Company name" placeholder="Acme Ltd" />
            <TextField label="Main domain" placeholder="acme.com" />
            <TextField label="Career page" placeholder="acme.com/careers" />
            <Select label="Type" options={['Career page', 'Home page', 'Job advert']} />
          </div>
          <div className="gc-row" style={{ marginTop: 16 }}><Button variant="primary">Add</Button></div>
        </Card>
        <Card>
          <div className="gc-row" style={{ marginBottom: 16 }}>
            <div style={{ flex: 1 }}><TextField label="Search" placeholder="Company or domain" /></div>
            <div style={{ width: 200 }}><Select label="Type" options={['All types', 'Career page', 'Home page', 'Job advert']} /></div>
          </div>
          <Table columns={['Company', 'Main domain', 'Website', 'Type', 'Date added', '']} rows={ROWS} />
        </Card>
      </div>
    </>
  );
}
