import Link from 'next/link';
import { Brand } from './Brand';
import { Icon } from './Icons';

export function AppHeader() {
  return (
    <header className="app-header">
      <div className="container header-inner">
        <Brand href="/clinics" />
        <nav className="app-nav" aria-label="Portal navigation">
          <Link href="/clinics" className="app-nav-link">
            Clinics
          </Link>
          <Link href="/#pricing" className="app-nav-link hide-mobile">
            Pricing
          </Link>
          <Link href="/clinics/new" className="btn btn-primary btn-sm">
            <Icon name="plus" size={16} />
            Add clinic
          </Link>
        </nav>
      </div>
    </header>
  );
}
