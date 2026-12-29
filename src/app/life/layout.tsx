import type { Metadata } from 'next';
import { LifePwaRegister } from '@/components/life/LifePwaRegister';
import { LifeOnlineGate } from '@/components/life/LifeOnlineGate';
import styles from './life-theme.module.css';

export const metadata: Metadata = {
  title: { default: 'Life OS', template: '%s · Life OS' },
  description: 'Персональний планер задач, фінансів і боргів',
  manifest: '/life/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Life OS' },
  robots: { index: false, follow: false },
};

export default function LifeRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${styles.root} min-h-screen antialiased`}>
      <LifePwaRegister />
      <LifeOnlineGate>{children}</LifeOnlineGate>
    </div>
  );
}
