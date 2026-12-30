import { PersonalPage } from '@/components/life/PersonalPage';

export const dynamic = 'force-dynamic';
export default async function Habits({searchParams}:{searchParams:Promise<{area?:string}>}) {
  return <PersonalPage habits area={(await searchParams).area}/>;
}
