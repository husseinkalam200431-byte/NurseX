import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/common';
import { AccountForm } from '@/components/forms/account-form';
import { PrivacyPanel } from '@/components/forms/privacy-panel';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/lib/auth';
import { formatPhone } from '@/lib/phone';
import { href } from '@/lib/i18n/config';
import { pageLocale } from '@/lib/page';

export default async function AccountPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, dict } = await pageLocale(params);
  const session = await requireSession(locale, href(locale, '/dashboard/account'));
  const p = session.profile;
  const supabase = await createClient();
  const { data: blockerRows } = await supabase.rpc('account_deletion_blockers');
  const blockers = Array.isArray(blockerRows) ? (blockerRows as string[]) : [];
  return (
    <div className="max-w-2xl">
      <PageHeader title={dict.dash.settings} />
      <Card>
        <CardHeader>
          <CardTitle>{dict.dash.accountSection}</CardTitle>
          <div className="flex flex-wrap items-center gap-2 pt-1 text-sm text-muted-foreground">
            <span className="ltr-isolate">{session.email}</span><Badge tone="blue">{dict.roles[p.role]}</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <AccountForm defaults={{ full_name: p.full_name, phone: p.phone ? formatPhone(p.phone) : '', locale: p.locale }} />
        </CardContent>
      </Card>
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>{dict.privacy.title}</CardTitle>
          <p className="pt-1 text-sm text-muted-foreground">{dict.privacy.intro}</p>
        </CardHeader>
        <CardContent>
          <PrivacyPanel blockers={blockers} />
        </CardContent>
      </Card>
    </div>
  );
}
