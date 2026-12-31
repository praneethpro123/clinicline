import Link from 'next/link';
import { Icon } from './Icons';

type Tab = 'dashboard' | 'call' | 'settings';

export function ClinicTabs({ clinicId, active }: { clinicId: string; active: Tab }) {
  const tabs: { key: Tab; label: string; href: string; icon: 'grid' | 'phone' | 'settings' }[] = [
    { key: 'dashboard', label: 'Dashboard', href: `/clinics/${clinicId}`, icon: 'grid' },
    { key: 'call', label: 'Call simulator', href: `/clinics/${clinicId}/call`, icon: 'phone' },
    { key: 'settings', label: 'Settings', href: `/clinics/${clinicId}/settings`, icon: 'settings' },
  ];
  return (
    <nav className="clinic-tabs" aria-label="Clinic workspace">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          className={`clinic-tab${active === tab.key ? ' is-active' : ''}`}
          aria-current={active === tab.key ? 'page' : undefined}
        >
          <Icon name={tab.icon} size={17} />
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
