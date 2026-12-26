import type { Metadata } from 'next';
import { LifePwaRegister } from '@/components/life/LifePwaRegister';

export const metadata: Metadata = {
  title: { default: 'Life OS', template: '%s · Life OS' },
  description: 'Персональний планер задач, фінансів і боргів',
  manifest: '/life/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Life OS' },
  robots: { index: false, follow: false },
};

export default function LifeRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F6F8FC] text-[#0B1220] antialiased">
      <LifePwaRegister />
      {children}
    </div>
  );
}
