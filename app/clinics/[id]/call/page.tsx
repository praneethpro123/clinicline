'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import { ClinicTabs } from '@/components/ClinicTabs';
import { CallExperience } from '@/components/CallExperience';
import { Icon } from '@/components/Icons';
import { ClinicNotFound, PortalLoading } from '@/components/PortalStates';
import { useDB } from '@/hooks/useDB';

export default function CallSimulatorPage() {
  const params = useParams<{ id: string }>();
  const clinicId = Array.isArray(params.id) ? params.id[0] : params.id;
  const db = useDB();

  if (!db) return <PortalLoading label="Opening the call simulator…" />;
  const clinic = db.clinics.find((item) => item.id === clinicId);
  if (!clinic) return <ClinicNotFound />;

  return (
    <>
      <AppHeader />
      <main className="workspace">
        <div className="workspace-top">
          <div>
            <Link href={`/clinics/${clinic.id}`} className="back-link">
              <Icon name="chevronRight" size={15} className="back-icon" />
              Dashboard
            </Link>
            <h1>Call simulator</h1>
            <p>
              Be the caller. Start a voice call in your browser or use text chat. Every call is saved to the dashboard
              with its transcript.
            </p>
          </div>
        </div>
        <ClinicTabs clinicId={clinic.id} active="call" />
        <CallExperience key={clinic.id} clinic={clinic} />
      </main>
    </>
  );
}
