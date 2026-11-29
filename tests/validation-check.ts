// Run after installing dependencies:  npx tsx tests/validation-check.ts  (checks the zod rules for categories, supervision, scope rules and document kinds)
import * as v from '../src/lib/validation';
let pass = 0, fail = 0;
const t = (name: string, cond: boolean) => { if (cond) pass++; else fail++; console.log((cond ? 'PASS  ' : 'FAIL  ') + name); };
const ok = (s: any, o: any) => s.safeParse(o).success;
// scope rules: leaving UNSET needs written source + date
t('scope: unset needs nothing', ok(v.scopeRuleSchema, { independent_home_care: 'unset' }));
t('scope: allowed without source is refused', !ok(v.scopeRuleSchema, { independent_home_care: 'allowed' }));
t('scope: allowed with short source is refused', !ok(v.scopeRuleSchema, { independent_home_care: 'allowed', source_note: 'abc', confirmed_on: '2026-11-01' }));
t('scope: allowed with source but no date is refused', !ok(v.scopeRuleSchema, { independent_home_care: 'allowed', source_note: 'Order letter 12/2026' }));
t('scope: allowed with source and date passes', ok(v.scopeRuleSchema, { independent_home_care: 'allowed', source_note: 'Order letter 12/2026', confirmed_on: '2026-11-01' }));
t('scope: invalid status is refused', !ok(v.scopeRuleSchema, { independent_home_care: 'yes' }));
// supervision
t('supervision: physician accepted', ok(v.supervisionSchema, { supervisor_type: 'physician', supervisor_name: 'Dr Test' }));
t('supervision: nurse accepted', ok(v.supervisionSchema, { supervisor_type: 'nurse', supervisor_name: 'Nurse Test', starts_on: '2026-12-01' }));
t('supervision: unknown type refused', !ok(v.supervisionSchema, { supervisor_type: 'agency', supervisor_name: 'X Y' }));
t('supervision: short name refused', !ok(v.supervisionSchema, { supervisor_type: 'nurse', supervisor_name: 'X' }));
t('supervision: bad date refused', !ok(v.supervisionSchema, { supervisor_type: 'nurse', supervisor_name: 'Nurse Test', starts_on: '01/12/2026' }));
// suspension / eligibility
t('suspension: reason required', !ok(v.suspensionSchema, { reason: '' }) && ok(v.suspensionSchema, { reason: 'Document under review' }));
t('eligibility: valid statuses', ['not_required','pending','verified','not_eligible'].every((s) => ok(v.eligibilitySchema, { status: s })));
t('eligibility: invalid status refused', !ok(v.eligibilitySchema, { status: 'approved' }));
// certificate kinds
for (const k of ['mph_permit','order_registration','degree','id_document','work_authorization','license','training','other'])
  t('certificate kind accepted: ' + k, ok(v.certificateMetaSchema, { kind: k, title: 'Test document' }));
t('certificate kind unknown refused', !ok(v.certificateMetaSchema, { kind: 'passport', title: 'Test document' }));
t('certificate: document number accepted', ok(v.certificateMetaSchema, { kind: 'mph_permit', title: 'Permit', document_number: 'LB-12345' }));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
