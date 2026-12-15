type ClassValue = string | false | null | undefined | 0;

/** Joins truthy class names. Variants are designed not to conflict, so no merging is needed. */
export function cn(...classes: ClassValue[]): string {
  return classes.filter(Boolean).join(' ');
}
