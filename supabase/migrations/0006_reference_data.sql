-- =====================================================================
-- NurseX — specializations, platform settings, (inactive) billing plans
-- =====================================================================

insert into public.specializations (slug, name_en, name_ar) values
  ('general-nursing',   'General nursing',               'التمريض العام'),
  ('elderly-care',      'Elderly care',                  'رعاية المسنين'),
  ('post-surgical',     'Post-surgical care',            'العناية بعد العمليات الجراحية'),
  ('wound-care',        'Wound & dressing care',         'العناية بالجروح والضمادات'),
  ('injections-iv',     'Injections & IV therapy',       'الحقن والمصل الوريدي'),
  ('pediatric',         'Pediatric nursing',             'تمريض الأطفال'),
  ('neonatal',          'Newborn care',                  'رعاية حديثي الولادة'),
  ('mother-baby',       'Mother & baby care',            'رعاية الأم والطفل'),
  ('icu-critical',      'Critical / ICU care',           'العناية المركزة'),
  ('home-ventilation',  'Oxygen & respiratory care',     'العناية التنفسية والأكسجين'),
  ('dialysis-renal',    'Renal & dialysis care',         'رعاية الكلى وغسيل الكلى'),
  ('diabetes',          'Diabetes care',                 'رعاية مرضى السكري'),
  ('cardiac',           'Cardiac care',                  'رعاية القلب'),
  ('oncology',          'Oncology care',                 'رعاية مرضى الأورام'),
  ('neurological',      'Stroke & neurological care',    'رعاية الأمراض العصبية والجلطات'),
  ('dementia',          'Alzheimer''s & dementia care',  'رعاية الخرف والزهايمر'),
  ('palliative',        'Palliative care',               'الرعاية التلطيفية'),
  ('rehabilitation',    'Rehabilitation support',        'دعم إعادة التأهيل'),
  ('mental-health',     'Mental health nursing',         'التمريض النفسي'),
  ('catheter-ostomy',   'Catheter & ostomy care',        'العناية بالقسطرة والفغر')
on conflict (slug) do nothing;

insert into public.platform_settings (key, value) values
  ('cases_require_approval', 'true'),     -- new cases wait for admin approval before going public
  ('default_currency',       '"USD"'),
  ('payments_enabled',       'false'),    -- no payment processing until approved by the owner
  ('commission_enabled',     'false'),    -- commission is only RECORDED on completion when true
  ('commission_rate',        '0.10'),
  ('subscriptions_enabled',  'false'),
  ('featured_enabled',       'false')
on conflict (key) do nothing;

-- Revenue architecture: plans exist but stay inactive until the owner approves them.
insert into public.plans (code, audience, name_en, name_ar, price_usd, interval, features, active) values
  ('nurse_premium', 'nurse',  'Nurse Premium', 'اشتراك الممرض المميز', 9.99,  'month', '["priority_listing","featured_badge","analytics"]', false),
  ('agency_basic',  'agency', 'Agency Basic',  'اشتراك الوكالة الأساسي', 29.00, 'month', '["up_to_20_nurses","case_publishing"]', false),
  ('agency_pro',    'agency', 'Agency Pro',    'اشتراك الوكالة المتقدم', 79.00, 'month', '["unlimited_nurses","featured_cases","advanced_stats"]', false)
on conflict (code) do nothing;
