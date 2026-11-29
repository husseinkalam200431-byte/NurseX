-- =====================================================================
-- NurseX — Lebanon: 8 governorates and principal cities / towns (EN + AR)
-- Admins can add or deactivate locations from the Admin Dashboard.
-- =====================================================================

insert into public.governorates (slug, name_en, name_ar) values
  ('beirut',         'Beirut',          'بيروت'),
  ('mount-lebanon',  'Mount Lebanon',   'جبل لبنان'),
  ('north',          'North Lebanon',   'الشمال'),
  ('akkar',          'Akkar',           'عكار'),
  ('bekaa',          'Bekaa',           'البقاع'),
  ('baalbek-hermel', 'Baalbek-Hermel',  'بعلبك الهرمل'),
  ('south',          'South Lebanon',   'الجنوب'),
  ('nabatieh',       'Nabatieh',        'النبطية')
on conflict (slug) do nothing;

insert into public.cities (governorate_id, name_en, name_ar)
select g.id, v.en, v.ar
from (values
  -- Beirut
  ('beirut','Achrafieh','الأشرفية'), ('beirut','Hamra','الحمرا'), ('beirut','Verdun','فردان'),
  ('beirut','Ras Beirut','رأس بيروت'), ('beirut','Mazraa','المزرعة'), ('beirut','Badaro','بدارو'),
  ('beirut','Gemmayzeh','الجميزة'), ('beirut','Ain El Mreisseh','عين المريسة'), ('beirut','Msaytbeh','المصيطبة'),
  ('beirut','Tariq El Jdideh','طريق الجديدة'), ('beirut','Ras El Nabaa','رأس النبع'), ('beirut','Bachoura','البسطة'),
  ('beirut','Sodeco','السوديكو'), ('beirut','Downtown Beirut','وسط بيروت'),
  -- Mount Lebanon
  ('mount-lebanon','Baabda','بعبدا'), ('mount-lebanon','Hazmieh','الحازمية'), ('mount-lebanon','Hadath','الحدث'),
  ('mount-lebanon','Furn El Chebbak','فرن الشباك'), ('mount-lebanon','Chiyah','الشياح'), ('mount-lebanon','Haret Hreik','حارة حريك'),
  ('mount-lebanon','Bourj El Barajneh','برج البراجنة'), ('mount-lebanon','Ghobeiry','الغبيري'),
  ('mount-lebanon','Choueifat','الشويفات'), ('mount-lebanon','Khalde','خلدة'), ('mount-lebanon','Aley','عاليه'),
  ('mount-lebanon','Bhamdoun','بحمدون'), ('mount-lebanon','Sofar','صوفر'), ('mount-lebanon','Ain Saadeh','عين سعادة'),
  ('mount-lebanon','Damour','الدامور'), ('mount-lebanon','Jiyeh','الجية'), ('mount-lebanon','Deir El Qamar','دير القمر'),
  ('mount-lebanon','Beiteddine','بيت الدين'), ('mount-lebanon','Baakline','بعقلين'),
  ('mount-lebanon','Sin El Fil','سن الفيل'), ('mount-lebanon','Dekwaneh','الدكوانة'), ('mount-lebanon','Jdeideh','الجديدة'),
  ('mount-lebanon','Bourj Hammoud','برج حمود'), ('mount-lebanon','Antelias','أنطلياس'), ('mount-lebanon','Jal El Dib','جل الديب'),
  ('mount-lebanon','Zalka','الزلقا'), ('mount-lebanon','Naccache','النقاش'), ('mount-lebanon','Dbayeh','ضبية'),
  ('mount-lebanon','Broummana','برمانا'), ('mount-lebanon','Beit Mery','بيت مري'), ('mount-lebanon','Bikfaya','بكفيا'),
  ('mount-lebanon','Mansourieh','المنصورية'), ('mount-lebanon','Jounieh','جونيه'), ('mount-lebanon','Kaslik','الكسليك'),
  ('mount-lebanon','Zouk Mosbeh','زوق مصبح'), ('mount-lebanon','Zouk Mikael','زوق مكايل'), ('mount-lebanon','Ghazir','غزير'),
  ('mount-lebanon','Faraya','فاريا'), ('mount-lebanon','Adma','أدما'), ('mount-lebanon','Byblos (Jbeil)','جبيل'),
  ('mount-lebanon','Amchit','عمشيت'), ('mount-lebanon','Halat','حالات'),
  -- North Lebanon
  ('north','Tripoli','طرابلس'), ('north','El Mina','الميناء'), ('north','Beddawi','البداوي'), ('north','Qalamoun','القلمون'),
  ('north','Batroun','البترون'), ('north','Chekka','شكا'), ('north','Amioun','أميون'), ('north','Kousba','كوسبا'),
  ('north','Zgharta','زغرتا'), ('north','Ehden','إهدن'), ('north','Bsharri','بشري'), ('north','Enfeh','أنفه'),
  ('north','Minieh','المنية'), ('north','Sir El Dinniyeh','سير الضنية'),
  -- Akkar
  ('akkar','Halba','حلبا'), ('akkar','Qobayat','القبيات'), ('akkar','Bebnine','ببنين'), ('akkar','Fnaydeq','فنيدق'),
  ('akkar','Al-Abdeh','العبدة'), ('akkar','Berqayel','برقايل'), ('akkar','Mechmech','مشمش'),
  -- Bekaa
  ('bekaa','Zahle','زحلة'), ('bekaa','Chtaura','شتورا'), ('bekaa','Rayak','رياق'), ('bekaa','Bar Elias','بر الياس'),
  ('bekaa','Anjar','عنجر'), ('bekaa','Saadnayel','سعدنايل'), ('bekaa','Ksara','كسارة'), ('bekaa','Taalabaya','تعلبايا'),
  ('bekaa','Joub Jannine','جب جنين'), ('bekaa','Sohmor','سحمر'), ('bekaa','Mashghara','المشغرة'),
  ('bekaa','Rashaya','راشيا'), ('bekaa','Kab Elias','كب الياس'),
  -- Baalbek-Hermel
  ('baalbek-hermel','Baalbek','بعلبك'), ('baalbek-hermel','Hermel','الهرمل'), ('baalbek-hermel','Deir El Ahmar','دير الأحمر'),
  ('baalbek-hermel','Ras Baalbek','رأس بعلبك'), ('baalbek-hermel','Arsal','عرسال'), ('baalbek-hermel','Brital','بريتال'),
  ('baalbek-hermel','Douris','دورس'), ('baalbek-hermel','Labweh','اللبوة'), ('baalbek-hermel','Qaa','القاع'),
  ('baalbek-hermel','Chmestar','شمسطار'),
  -- South Lebanon
  ('south','Sidon (Saida)','صيدا'), ('south','Tyre (Sour)','صور'), ('south','Jezzine','جزين'), ('south','Ghazieh','الغازية'),
  ('south','Sarafand','صرفند'), ('south','Maghdouche','مغدوشة'), ('south','Abra','عبرا'), ('south','Darb El Sim','درب السيم'),
  ('south','Qana','قانا'), ('south','Naqoura','الناقورة'), ('south','Bourj Rahhal','برج رحال'), ('south','Deir Qanoun El Nahr','دير قانون النهر'),
  -- Nabatieh
  ('nabatieh','Nabatieh','النبطية'), ('nabatieh','Marjayoun','مرجعيون'), ('nabatieh','Hasbaya','حاصبيا'),
  ('nabatieh','Bint Jbeil','بنت جبيل'), ('nabatieh','Khiam','الخيام'), ('nabatieh','Kfar Roummane','كفررمان'),
  ('nabatieh','Zawtar','زوطر'), ('nabatieh','Yohmor','يحمر'), ('nabatieh','Arnoun','أرنون'), ('nabatieh','Ansar','أنصار'),
  ('nabatieh','Kfarkela','كفركلا'), ('nabatieh','Ebba','عبا'), ('nabatieh','Qlayaa','القليعة'), ('nabatieh','Ain Ebel','عين إبل'),
  ('nabatieh','Rmeish','رميش'), ('nabatieh','Tebnine','تبنين')
) as v(slug, en, ar)
join public.governorates g on g.slug = v.slug
on conflict (governorate_id, name_en) do nothing;
