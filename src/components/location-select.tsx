'use client';

import { useMemo, useState } from 'react';
import { Select, Field } from '@/components/ui/form-controls';
import { useDict } from '@/components/dictionary-provider';
import type { RefCity, RefItem } from '@/lib/refdata';

/** Dependent governorate → city selects. Works inside plain forms (named inputs) and React Hook Form (onChange). */
export function LocationSelect({
  governorates, cities, defaultGov = '', defaultCity = '', onChange, required, errors, govName = 'governorate_id', cityName = 'city_id', disabled,
}: {
  governorates: RefItem[]; cities: RefCity[]; defaultGov?: string | number | null; defaultCity?: string | number | null;
  onChange?: (gov: string, city: string) => void; required?: boolean; errors?: { gov?: string; city?: string };
  govName?: string; cityName?: string; disabled?: boolean;
}) {
  const dict = useDict();
  const [gov, setGov] = useState(String(defaultGov ?? ''));
  const [city, setCity] = useState(String(defaultCity ?? ''));
  const options = useMemo(() => cities.filter((c) => String(c.governorate_id) === gov), [cities, gov]);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={dict.common.governorate} required={required} error={errors?.gov} htmlFor={govName}>
        <Select id={govName} name={govName} value={gov} disabled={disabled} aria-invalid={!!errors?.gov}
          onChange={(e) => { setGov(e.target.value); setCity(''); onChange?.(e.target.value, ''); }}>
          <option value="">{dict.common.selectGovernorate}</option>
          {governorates.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </Select>
      </Field>
      <Field label={dict.common.city} error={errors?.city} htmlFor={cityName}>
        <Select id={cityName} name={cityName} value={city} disabled={disabled || !gov}
          onChange={(e) => { setCity(e.target.value); onChange?.(gov, e.target.value); }}>
          <option value="">{dict.common.selectCity}</option>
          {options.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </Field>
    </div>
  );
}
