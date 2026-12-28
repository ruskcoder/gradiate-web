/** Undo `courseKeyOf` (`course|name`). Only the first `|` separates: a class name may contain one. */
export function splitCourseKey(key: string): [course: string, name: string] {
  const at = key.indexOf('|');
  return at === -1 ? [key, ''] : [key.slice(0, at), key.slice(at + 1)];
}
