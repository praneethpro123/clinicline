import Link from 'next/link';
import { AppHeader } from './AppHeader';
import { Icon } from './Icons';

export function PortalLoading({ label = 'Loading…' }: { label?: string }) {
  return (
    <>
      <AppHeader />
      <main className="workspace">
        <div className="page-loading" role="status">
          <span className="spinner" aria-hidden="true" />
          <span>{label}</span>
        </div>
      </main>
    </>
  );
}

export function ClinicNotFound() {
  return (
    <>
      <AppHeader />
      <main className="workspace">
        <div className="empty-state empty-large">
          <span className="empty-icon">
            <Icon name="mapPin" size={26} />
          </span>
          <h1>We could not find that clinic.</h1>
          <p>It may have been removed, or it lives in a different browser. Clinics in this demo are stored per browser.</p>
          <div className="empty-actions">
            <Link href="/clinics" className="btn btn-primary">
              View all clinics
            </Link>
            <Link href="/clinics/new" className="btn btn-secondary">
              <Icon name="plus" size={17} />
              Add a clinic
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}
