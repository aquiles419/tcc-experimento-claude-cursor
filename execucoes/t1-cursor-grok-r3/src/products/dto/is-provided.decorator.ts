import { ValidateIf, ValidationOptions } from 'class-validator';

export function IsProvided(
  validationOptions?: ValidationOptions,
): PropertyDecorator {
  return ValidateIf(
    (_object: object, value: unknown) => value !== undefined,
    validationOptions,
  );
}
