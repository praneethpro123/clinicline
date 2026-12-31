import Link from 'next/link';
import { Brand } from './Brand';
import { Icon } from './Icons';

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Brand />
        <nav className="site-nav" aria-label="Main navigation">
          <a href="#features">What it does</a>
          <a href="#how-it-works">How it works</a>
          <a href="#pricing">Pricing</a>
          <a href="#contact">Contact</a>
        </nav>
        <div className="header-actions">
          <Link href="/clinics" className="btn btn-ghost btn-sm header-portal">
            Clinic portal
          </Link>
          <a href="#contact" className="btn btn-primary btn-sm">
            Book a demo
            <Icon name="arrowRight" size={15} />
          </a>
        </div>
      </div>
    </header>
  );
}
