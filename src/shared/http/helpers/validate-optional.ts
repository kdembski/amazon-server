// Leaves out a field missing in a partial update
export function validateOptional<T>(value: unknown, validate: (value: unknown) => T) {
  return value === undefined ? undefined : validate(value);
}
