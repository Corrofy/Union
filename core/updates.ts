/** Whether a source is Union's own (used by web to label trusted Union plugins/bundles). */
export function official(source: string) {
  return /^union\//i.test(source) || /^(https:\/\/(www\.)?github\.com\/|(ssh:\/\/)?git@github\.com[/:])union\//i.test(source)
}
