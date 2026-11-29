import { Database, KeyRound, PlayCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

/** Shown instead of database-backed pages until Supabase credentials are configured. Bilingual on purpose. */
export default function SetupPage() {
  const steps = [
    { icon: Database, en: 'Create a free project at supabase.com and run the SQL files in supabase/migrations (in order).', ar: 'أنشئ مشروعًا مجانيًا على supabase.com ونفّذ ملفات SQL الموجودة في supabase/migrations بالترتيب.' },
    { icon: KeyRound, en: 'Copy .env.example to .env.local and paste your Supabase URL and anon key.', ar: 'انسخ الملف .env.example إلى .env.local والصق رابط Supabase والمفتاح العام (anon key).' },
    { icon: PlayCircle, en: 'Restart the server (npm run dev). See README.md for the full guide.', ar: 'أعد تشغيل الخادم (npm run dev). راجع README.md للدليل الكامل.' },
  ];
  return (
    <div className="container max-w-2xl py-16">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">NurseX — setup required / مطلوب إعداد المنصة</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <p className="text-sm text-muted-foreground">The database is not connected yet. / لم يتم ربط قاعدة البيانات بعد.</p>
          <ol className="space-y-4">
            {steps.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><s.icon className="h-5 w-5" /></span>
                <div className="text-sm">
                  <p>{s.en}</p>
                  <p className="mt-1 text-muted-foreground" dir="rtl" lang="ar">{s.ar}</p>
                </div>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
