import { NurseWorkspace } from '@/components/dashboard/nurse-workspace';
import { PageHeader } from '@/components/common';
import { Alert } from '@/components/ui/alert';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { pageLocale } from '@/lib/page';

export default async function NurseProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, dict } = await pageLocale(params);
  const session = await requireRole(locale, ['nurse']);
  const supabase = await createClient();
  const { data: nurse } = await supabase.from('nurse_profiles').select('id').eq('user_id', session.userId).maybeSingle();
  return (
    <div>
      <PageHeader title={dict.dash.nurse.profileEditor} subtitle={dict.dash.nurse.verificationHelp} />
      {nurse ? <NurseWorkspace nurseId={nurse.id} ownerKind="nurse" dict={dict} locale={locale} /> : <Alert tone="error">{dict.errors.notFound}</Alert>}
    </div>
  );
}
