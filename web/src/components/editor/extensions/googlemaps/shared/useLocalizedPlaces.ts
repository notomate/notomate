import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { getGooglePlace, type PlaceDetails } from '@/api/googleMaps'
import { useWorkspaceStore } from '@/stores/workspace'
import type { MapMarker, Waypoint } from './types'

// Notes store places in the language of whoever added them. These hooks show
// them in the reader's language instead, for display only: the note itself is
// never changed. While loading, on errors and for readers outside the
// workspace (who can't query Google through it), the stored text is shown.

interface PlaceRef {
  placeId?: string
  // The language the stored text is in, when known.
  language?: string
}

// Google may answer "en" with a regional code such as "en-US".
const isLanguage = (stored: string | undefined, wanted: string) =>
  !!stored && (stored === wanted || stored.split('-')[0] === wanted)

const placeLanguage = (place?: PlaceDetails) =>
  place?.language ?? place?.primaryTypeDisplayName?.languageCode

// Returns the details fetched for each place that needs translating, by place ID.
const useTranslatedPlaces = (workspaceId: string | undefined, refs: PlaceRef[]) => {
  const { i18n } = useTranslation()
  const language = i18n.language
  const isMember = useWorkspaceStore(s => s.workspaces.some(w => w.id === workspaceId))

  const ids = isMember
    ? [...new Set(refs.flatMap(r => (r.placeId && !isLanguage(r.language, language) ? [r.placeId] : [])))]
    : []
  const translated = useQueries({
    queries: ids.map(id => ({
      // Shared with PlaceDetailPanel.
      queryKey: ['googlePlace', workspaceId, id, language],
      queryFn: () => getGooglePlace(workspaceId!, id, language),
      staleTime: 10 * 60 * 1000,
      retry: false,
    })),
    combine: results => results.map(r => r.data),
  })

  const idsKey = ids.join(',')
  return useMemo(() => {
    const byId = new Map<string, PlaceDetails>()
    idsKey.split(',').forEach((id, i) => {
      const place = translated[i]
      if (place) byId.set(id, place)
    })
    return byId
  }, [idsKey, translated])
}

// Takes over only the text that depends on the language, so ratings and photos
// still match the time the note says they were fetched.
const translatePlace = (stored: PlaceDetails, translated?: PlaceDetails): PlaceDetails => {
  if (!translated) return stored
  const weekdayDescriptions = translated.regularOpeningHours?.weekdayDescriptions
  return {
    ...stored,
    displayName: translated.displayName ?? stored.displayName,
    formattedAddress: translated.formattedAddress ?? stored.formattedAddress,
    primaryTypeDisplayName: translated.primaryTypeDisplayName ?? stored.primaryTypeDisplayName,
    editorialSummary: translated.editorialSummary ?? stored.editorialSummary,
    regularOpeningHours: stored.regularOpeningHours && weekdayDescriptions
      ? { ...stored.regularOpeningHours, weekdayDescriptions }
      : stored.regularOpeningHours,
  }
}

export const useLocalizedPlaces = (workspaceId: string | undefined, places: PlaceDetails[]) => {
  const translated = useTranslatedPlaces(workspaceId, places.map(p => ({ placeId: p.id, language: placeLanguage(p) })))
  return useMemo(() => places.map(p => translatePlace(p, translated.get(p.id))), [places, translated])
}

export const useLocalizedMarkers = (workspaceId: string | undefined, markers: MapMarker[]) => {
  const translated = useTranslatedPlaces(workspaceId, markers.map(m => ({
    placeId: m.details && m.placeId,
    language: placeLanguage(m.details),
  })))
  return useMemo(() => markers.map(m => {
    const place = m.placeId ? translated.get(m.placeId) : undefined
    if (!m.details || !place) return m
    return {
      ...m,
      // A name the user typed stays as it is.
      name: m.name === m.details.displayName?.text ? place.displayName?.text ?? m.name : m.name,
      address: place.formattedAddress ?? m.address,
      details: translatePlace(m.details, place),
    }
  }), [markers, translated])
}

export const useLocalizedWaypoints = (workspaceId: string | undefined, waypoints: Waypoint[]) => {
  const translated = useTranslatedPlaces(workspaceId, waypoints)
  return useMemo(() => waypoints.map(w => {
    const place = w.placeId ? translated.get(w.placeId) : undefined
    return place
      ? { ...w, name: place.displayName?.text ?? w.name, address: place.formattedAddress ?? w.address }
      : w
  }), [waypoints, translated])
}
