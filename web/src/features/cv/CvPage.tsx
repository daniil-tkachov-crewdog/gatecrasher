import { Button, Card, EmptyState, PageHeader, Table } from '@gatecrasher/design';

export function CvPage() {
  return (
    <>
      <PageHeader title="CV" description="Your base CV and every CV generated for a job." actions={<Button variant="primary">Generate CV</Button>} />
      <div className="gc-grid-2">
        <Card title="Base CV" description="Used as the starting point for every tailored CV." actions={<Button>Upload PDF</Button>}>
          <div style={{ aspectRatio: '1 / 1.414', background: 'var(--surface-2)', borderRadius: 'var(--r-sm)', display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>
            PDF preview
          </div>
        </Card>
        <Card title="Generated CVs">
          <Table columns={['Company', 'Job advert', 'Created', '']} rows={[]} />
          <EmptyState>No CVs generated yet.</EmptyState>
        </Card>
      </div>
    </>
  );
}
