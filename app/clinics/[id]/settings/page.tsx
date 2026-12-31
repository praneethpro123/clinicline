'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import { ClinicForm } from '@/components/ClinicForm';
import { ClinicTabs } from '@/components/ClinicTabs';
import { Icon } from '@/components/Icons';
import { ClinicNotFound, PortalLoading } from '@/components/PortalStates';
import { useDB } from '@/hooks/useDB';

export default function ClinicSettingsPage() {
  const params = useParams<{ id: string }>();
  const clinicId = Array.isArray(params.id) ? params.id[0] : params.id;
  const db = useDB();

  if (!db) return <PortalLoading label="Opening clinic settings…" />;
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
            <p>Clinic settings. Changes apply to new calls right away, and existing bookings keep their details.</p>
          </div>
        </div>
        <ClinicTabs clinicId={clinic.id} active="settings" />
        <ClinicForm key={clinic.id} clinic={clinic} />
      </main>
    </>
  );
}
