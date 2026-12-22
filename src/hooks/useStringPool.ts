import { strings, type StringItem } from '../data/strings'

/** Every string with its stock. The data is part of the build, so it is there from the first paint. */
export function useStringPool(): StringItem[] {
  return strings
}
