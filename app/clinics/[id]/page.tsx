'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import { ClinicTabs } from '@/components/ClinicTabs';
import { Dashboard } from '@/components/Dashboard';
import { Icon } from '@/components/Icons';
import { ClinicNotFound, PortalLoading } from '@/components/PortalStates';
import { useDB } from '@/hooks/useDB';
import { formatPhone } from '@/lib/time';

export default function ClinicDashboardPage() {
  const params = useParams<{ id: string }>();
  const clinicId = Array.isArray(params.id) ? params.id[0] : params.id;
  const db = useDB();

  if (!db) return <PortalLoading label="Opening the dashboard…" />;
  const clinic = db.clinics.find((item) => item.id === clinicId);
  if (!clinic) return <ClinicNotFound />;

  return (
    <>
      <AppHeader />
      <main className="workspace">
        <div className="workspace-top">
          <div>
            <Link href="/clinics" className="back-link">
              <Icon name="chevronRight" size={15} className="back-icon" />
              All clinics
            </Link>
            <h1>{clinic.name}</h1>
            <p className="clinic-meta">
              <span>
                <Icon name="mapPin" size={15} />
                {clinic.address}
              </span>
              {clinic.phone ? (
                <span>
                  <Icon name="phone" size={15} />
                  {formatPhone(clinic.phone)}
                </span>
              ) : null}
            </p>
          </div>
          <div className="workspace-actions">
            <Link href={`/clinics/${clinic.id}/call`} className="btn btn-primary">
              <Icon name="mic" size={18} />
              Start test call
            </Link>
          </div>
        </div>

        <ClinicTabs clinicId={clinic.id} active="dashboard" />
        <Dashboard clinic={clinic} appointments={db.appointments} calls={db.calls} />
      </main>
    </>
  );
}
