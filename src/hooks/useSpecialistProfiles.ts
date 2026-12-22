import type { StringSpecialistProfile } from '../data/stringSpecialistProfiles.js'
import { content } from '../lib/content.js'
import { mapSpecialistProfiles } from '../services/specialistProfileService.js'

const profiles = mapSpecialistProfiles(content.specialist_profiles)

/** Hands-on ratings by string id. Part of the build, so there is nothing to wait for. */
export function useSpecialistProfiles(): Record<string, StringSpecialistProfile> {
  return profiles
}
