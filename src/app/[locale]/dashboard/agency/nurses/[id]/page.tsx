import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { NurseWorkspace } from '@/components/dashboard/nurse-workspace';
import { PageHeader } from '@/components/common';
import { buttonVariants } from '@/components/ui/button';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { href } from '@/lib/i18n/config';
import { pageLocale } from '@/lib/page';

export default async function AgencyNursePage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: rawLocale, id } = await params;
  const { locale, dict } = await pageLocale(Promise.resolve({ locale: rawLocale }));
  const session = await requireRole(locale, ['agency']);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: nurse } = await supabase.from('nurse_profiles').select('id, display_name').eq('id', id).eq('agency_id', session.userId).maybeSingle();
  if (!nurse) notFound();
  return (
    <div>
      <PageHeader
        title={nurse.display_name}
        subtitle={dict.dash.agency.editNurse}
        actions={<Link href={href(locale, '/dashboard/agency')} className={buttonVariants({ variant: 'outline', size: 'sm' })}><ArrowLeft className="h-4 w-4 rtl:rotate-180" />{dict.dash.agency.myNurses}</Link>}
      />
      <NurseWorkspace nurseId={id} ownerKind="agency" dict={dict} locale={locale} />
    </div>
  );
}
