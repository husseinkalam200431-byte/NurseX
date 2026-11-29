import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { ActionButton } from '@/components/action-controls';
import { Avatar, PageHeader } from '@/components/common';
import { AgencyProfileForm } from '@/components/dashboard/agency-forms';
import { AvatarUpload } from '@/components/dashboard/nurse-forms';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { getRefData } from '@/lib/refdata';
import { requestAgencyVerificationAction } from '@/actions/agency';
import { pageLocale } from '@/lib/page';

export default async function AgencyProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, dict } = await pageLocale(params);
  const session = await requireRole(locale, ['agency']);
  const t = dict.dash.agency;
  const supabase = await createClient();
  const ref = await getRefData(locale);
  const [{ data: a }, { data: priv }] = await Promise.all([
    supabase.from('agency_profiles').select('*').eq('id', session.userId).maybeSingle(),
    supabase.from('agency_private').select('license_number').eq('agency_id', session.userId).maybeSingle(),
  ]);
  if (!a) return <Alert tone="error">{dict.errors.notFound}</Alert>;
  const canRequest = a.verification_status === 'unverified' || a.verification_status === 'rejected';

  return (
    <div className="space-y-6">
      <PageHeader title={t.agencyProfile} />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardContent className="pt-5">
            <AgencyProfileForm
              defaults={{ agency_name: a.agency_name ?? '', description: a.description ?? '', license_number: priv?.license_number ?? '', governorate_id: a.governorate_id ? String(a.governorate_id) : '', city_id: a.city_id ? String(a.city_id) : '' }}
              governorates={ref.governorates} cities={ref.cities} />
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>{dict.dash.nurse.verificationTitle}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <StatusBadge status={a.verification_status} label={(dict.enums.verification as Record<string, string>)[a.verification_status]} />
              {a.verification_status === 'rejected' && a.verification_note && <Alert tone="error">{a.verification_note}</Alert>}
              {canRequest && <ActionButton action={requestAgencyVerificationAction} variant="teal">{t.requestVerification}</ActionButton>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>{t.logo}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Avatar name={a.agency_name} src={a.logo_url} size={64} />
              <AvatarUpload target={{ kind: 'agency', id: session.userId }} label={dict.dash.nurse.uploadPhoto} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
