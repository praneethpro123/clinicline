import type { Metadata } from 'next';
import Link from 'next/link';
import { AppHeader } from '@/components/AppHeader';
import { ClinicForm } from '@/components/ClinicForm';
import { Icon } from '@/components/Icons';

export const metadata: Metadata = {
  title: 'Add a clinic',
};

export default function NewClinicPage() {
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
            <h1>Add a clinic</h1>
            <p>Set up a new business in about two minutes. Only the name, address and one service are required.</p>
          </div>
        </div>
        <ClinicForm />
      </main>
    </>
  );
}
