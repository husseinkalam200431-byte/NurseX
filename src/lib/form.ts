import { zodResolver } from '@hookform/resolvers/zod';
import type { FieldValues, Resolver } from 'react-hook-form';
import type { ZodTypeAny } from 'zod';

/** zodResolver typed against the schema's *input* shape (forms hold raw strings; transforms run on submit). */
export function zResolver<V extends FieldValues>(schema: ZodTypeAny): Resolver<V> {
  return zodResolver(schema) as unknown as Resolver<V>;
}
