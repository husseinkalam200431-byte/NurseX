import { AuthShell } from '@/components/auth-shell';
import { ResetForm } from '@/components/forms/auth-forms';
import { pageLocale } from '@/lib/page';

export default async function ResetPasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { dict } = await pageLocale(params);
  return (
    <AuthShell title={dict.auth.newPasswordTitle}>
      <ResetForm />
    </AuthShell>
  );
}
