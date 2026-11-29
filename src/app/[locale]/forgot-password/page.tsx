import { AuthShell } from '@/components/auth-shell';
import { ForgotForm } from '@/components/forms/auth-forms';
import { pageLocale } from '@/lib/page';

export default async function ForgotPasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { dict } = await pageLocale(params);
  return (
    <AuthShell title={dict.auth.forgotTitle} subtitle={dict.auth.forgotSubtitle}>
      <ForgotForm />
    </AuthShell>
  );
}
