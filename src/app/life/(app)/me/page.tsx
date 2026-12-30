import { PersonalPage } from '@/components/life/PersonalPage';

export const dynamic = 'force-dynamic';
export default function Me() {
  return <PersonalPage habits={false}/>;
}
