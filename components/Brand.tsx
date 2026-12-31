import Link from 'next/link';
import { Icon } from './Icons';

export function Brand({ href = '/', tone = 'dark' }: { href?: string; tone?: 'dark' | 'light' }) {
  return (
    <Link href={href} className={`brand brand-${tone}`} aria-label="ClinicLine home">
      <span className="brand-mark">
        <Icon name="phone" size={17} />
      </span>
      <span className="brand-word">
        Clinic<span>Line</span>
      </span>
    </Link>
  );
}
