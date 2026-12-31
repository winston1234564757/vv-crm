import { requireLifePageUser } from '@/lib/life/auth';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { LifeShell } from '@/components/life/LifeShell';
import { OfflineInbox } from '@/components/life/OfflineInbox';
import { planSnapshot } from '@/lib/life/services/plan';
import { listCategories } from '@/lib/life/services/finance';
import { formatMinor } from '@/lib/life/domain/money';

export default async function LifeAppLayout({ children }: { children: React.ReactNode }) {
  const { user, supabase } = await requireLifePageUser();
  const [{ settings }, snapshot] = await Promise.all([
    getOrCreateSettings(supabase, user.id), planSnapshot(supabase,user.id).catch(()=>null),
  ]);
  const purchases=snapshot?.body.purchases ?? [];
  const categories=purchases.some(item=>item.quick)
    ? await listCategories(supabase,user.id,false).catch(()=>[]) : [];
  const quick=purchases.flatMap((item,index)=>{
    const category=categories.find(c=>c.id===item.categoryId && !c.is_system && c.kind==='expense');
    return item.quick && category ? [{
      href:'/life/finance#purchase-'+snapshot?.revision+'-'+index,
      label:category.name+' · '+formatMinor(item.amount),
    }] : [];
  });
  return (
    <LifeShell email={user.email ?? ''} timezone={settings.timezone} purchases={quick}>
      <OfflineInbox key={user.id} owner={user.id} zone={settings.timezone}/>
      {children}
    </LifeShell>
  );
}
