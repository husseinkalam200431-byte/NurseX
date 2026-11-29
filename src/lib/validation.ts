/**
 * Zod schemas shared by the browser (React Hook Form) and the server actions.
 * Messages are dictionary keys under `validation.*`, translated at render time.
 * Numeric inputs stay strings in forms and are parsed by the `num` helpers.
 */
import { z } from 'zod';
import { normalizePhone } from '@/lib/phone';
import { sanitizeText, todayBeirut } from '@/lib/utils';

const text = (min: number, max: number, minMsg = 'min') =>
  z.string().trim().min(min, min <= 1 ? 'required' : minMsg).max(max, 'max').transform(sanitizeText);
const optText = (max: number) => z.string().trim().max(max, 'max').transform(sanitizeText).optional().default('');
const optNum = z.string().trim().refine((v) => v === '' || (Number.isFinite(Number(v)) && Number(v) >= 0), 'number').default('');
const reqId = z.string().trim().min(1, 'required').regex(/^\d+$/, 'invalid');
const optId = z.string().trim().regex(/^\d*$/, 'invalid').default('');
const uuid = z.string().uuid('invalid');
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date');
const futureDate = dateStr.refine((d) => d >= todayBeirut(), 'datePast');

export const num = (v: string | undefined | null): number | null => (v === undefined || v === null || v.trim() === '' ? null : Number(v));
export const intOrNull = (v: string | undefined | null): number | null => { const n = num(v); return n === null ? null : Math.trunc(n); };

const email = z.string().trim().toLowerCase().min(1, 'required').email('email').max(200, 'max');
const phone = z.string().trim().default('').refine((v) => v === '' || normalizePhone(v) !== null, 'phone');
const password = z.string().min(10, 'passwordMin').max(72, 'max').regex(/\p{L}/u, 'passwordStrength').regex(/\d/, 'passwordStrength');

export const loginSchema = z.object({ email, password: z.string().min(1, 'required') });
export type LoginValues = z.input<typeof loginSchema>;

export const registerSchema = z
  .object({
    role: z.enum(['patient', 'nurse', 'agency']),
    full_name: text(2, 120, 'nameShort'),
    agency_name: z.string().trim().max(150, 'max').default(''),
    email, phone, password,
    confirm: z.string(),
    agree: z.literal(true, { errorMap: () => ({ message: 'agree' }) }),
  })
  .superRefine((v, ctx) => {
    if (v.password !== v.confirm) ctx.addIssue({ code: 'custom', path: ['confirm'], message: 'passwordMatch' });
    if (v.role === 'agency' && v.agency_name.trim().length < 2) ctx.addIssue({ code: 'custom', path: ['agency_name'], message: 'required' });
    if (v.role !== 'patient' && !v.phone) ctx.addIssue({ code: 'custom', path: ['phone'], message: 'required' });
  });
export type RegisterValues = z.input<typeof registerSchema>;

export const forgotSchema = z.object({ email });
export const resetSchema = z.object({ password, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'passwordMatch' });

export const accountSchema = z.object({ full_name: text(2, 120, 'nameShort'), phone, locale: z.enum(['en', 'ar']) });

export const contactSchema = z.object({
  name: text(2, 120, 'nameShort'), email, subject: optText(160), message: text(10, 3000),
  website: z.string().max(0).optional().default(''), // honeypot
});
export type ContactValues = z.input<typeof contactSchema>;

const shiftEnum = z.enum(['day', 'night', 'full_day', 'flexible']);
const unitEnum = z.enum(['hour', 'shift', 'day', 'total']);

const makeCaseSchema = <D extends z.ZodTypeAny>(startDate: D) => z
  .object({
    title: text(5, 140), care_summary: text(10, 1200),
    specialization_id: optId, patient_age_group: z.enum(['', 'infant', 'child', 'adult', 'elderly']).default(''),
    patient_gender: z.enum(['', 'female', 'male']).default(''),
    governorate_id: reqId, city_id: optId, start_date: startDate,
    duration_days: z.string().regex(/^\d+$/, 'number').refine((v) => Number(v) >= 1 && Number(v) <= 365, 'number'),
    shift: shiftEnum, hours_per_day: optId.refine((v) => v === '' || (Number(v) >= 1 && Number(v) <= 24), 'number'),
    budget_min_usd: optNum, budget_max_usd: optNum, price_unit: unitEnum,
    preferred_gender: z.enum(['any', 'female', 'male']),
    patient_name: optText(120), patient_age: optId.refine((v) => v === '' || Number(v) <= 120, 'number'),
    condition: optText(2000), care_needs: optText(2000), medical_notes: optText(4000), address: optText(500), contact_phone: phone,
  })
  .refine((v) => num(v.budget_min_usd) === null || num(v.budget_max_usd) === null || Number(v.budget_max_usd) >= Number(v.budget_min_usd), {
    path: ['budget_max_usd'], message: 'budgetRange',
  });
/** New cases must start today or later. When editing, an unchanged (already started) date stays valid; the database rejects a changed past date. */
export const caseSchema = makeCaseSchema(futureDate);
export const caseEditSchema = makeCaseSchema(dateStr);
export type CaseValues = z.input<typeof caseSchema>;

export const bookingSchema = z
  .object({ nurse_id: uuid, start_date: futureDate, end_date: dateStr, shift: shiftEnum, rate_unit: unitEnum, note: optText(1500) })
  .refine((v) => v.end_date >= v.start_date, { path: ['end_date'], message: 'dateRange' });
export type BookingValues = z.input<typeof bookingSchema>;

export const applySchema = z.object({
  case_id: uuid, nurse_id: uuid, message: optText(1500), proposed_rate_usd: optNum, proposed_unit: z.enum(['hour', 'shift', 'day', 'total']).default('day'),
});
export type ApplyValues = z.input<typeof applySchema>;

export const reviewSchema = z.object({ booking_id: uuid, rating: z.coerce.number().int().min(1, 'required').max(5), comment: optText(1500) });
export const messageSchema = z.object({ recipient_id: uuid, body: text(1, 2000) });
export const reportSchema = z.object({
  target_type: z.enum(['nurse', 'agency', 'case', 'booking', 'user', 'review']), target_id: uuid,
  reason: z.enum(['fraud', 'misconduct', 'fake_credentials', 'inappropriate', 'safety', 'other']), details: optText(2000),
});

export const nurseProfileSchema = z.object({
  display_name: text(2, 120, 'nameShort'), headline: optText(160), bio: optText(3000),
  gender: z.enum(['', 'female', 'male']).default(''), years_experience: z.string().regex(/^\d+$/, 'number').refine((v) => Number(v) <= 60, 'number').default('0'),
  education: optText(500), license_number: optText(60), languages: optText(200),
  governorate_id: optId, city_id: optId, hourly_rate_usd: optNum, shift_rate_usd: optNum, daily_rate_usd: optNum,
});

export const certificateMetaSchema = z.object({
  kind: z.enum(['mph_permit', 'order_registration', 'degree', 'id_document', 'work_authorization', 'license', 'training', 'other']),
  title: text(2, 160), issuer: optText(160), document_number: optText(80),
  issued_on: z.string().default('').refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'date'),
  expires_on: z.string().default('').refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'date'),
});

export const agencyProfileSchema = z.object({
  agency_name: text(2, 150), description: optText(2000), license_number: optText(60), governorate_id: optId, city_id: optId,
});

export const availabilitySchema = z.object({
  weekday: z.coerce.number().int().min(0).max(6), start_time: z.string().regex(/^\d{2}:\d{2}/, 'invalid'), end_time: z.string().regex(/^\d{2}:\d{2}/, 'invalid'),
}).refine((v) => v.start_time !== v.end_time, { path: ['end_time'], message: 'invalid' });

export const noteSchema = z.object({ note: optText(1000) });

/** Professional categories (Law 221/2021), supervision and scope rules. */
export const supervisionSchema = z.object({
  supervisor_type: z.enum(['physician', 'nurse']), supervisor_name: text(2, 120), supervisor_license_ref: optText(80),
  starts_on: z.string().default('').refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'date'),
  ends_on: z.string().default('').refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'date'),
});
export const suspensionSchema = z.object({ reason: text(3, 500) });
export const eligibilitySchema = z.object({ status: z.enum(['not_required', 'pending', 'verified', 'not_eligible']), note: optText(500) });
export const scopeRuleSchema = z.object({
  independent_home_care: z.enum(['unset', 'allowed', 'allowed_supervised', 'not_allowed']),
  source_note: optText(500), confirmed_by: optText(160),
  confirmed_on: z.string().default('').refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'date'),
}).refine((v) => v.independent_home_care === 'unset' || (v.source_note.trim().length >= 5 && v.confirmed_on !== ''), { message: 'sourceRequired', path: ['source_note'] });
export const locationSchema = z.object({ name_en: text(2, 80), name_ar: text(2, 80), slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,50}$/, 'invalid').optional() });

/** First validation issue → { field: messageKey } */
export function zodFields(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
