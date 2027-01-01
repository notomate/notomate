import axios from 'axios';
import type { HomeStats } from '@/api/home';
import { searchParams, type SearchNotesParams, type SearchNotesResult } from '@/api/search';

/**
 * A user's notes, as far as the viewer may see them: the public ones to anyone, and to
 * those signed in also the ones shared in their workspaces and their own private ones.
 */
export interface UserProfile {
  id: string;
  name: string;
  avatar_url: string;
}

/** 404 for someone the viewer shares no workspace with and sees no notes of. */
export const getUserProfile = async (userId: string): Promise<UserProfile> => {
  const response = await axios.get(`/api/v1/users/${userId}`);
  return response.data;
};

export const searchUserNotes = async (userId: string, p: Omit<SearchNotesParams, 'creatorId'>): Promise<SearchNotesResult> => {
  const response = await axios.get(`/api/v1/users/${userId}/notes?${searchParams(p)}`);
  return response.data;
};

export const getUserStats = async (userId: string, days: number): Promise<HomeStats> => {
  const response = await axios.get(`/api/v1/users/${userId}/stats`, { params: { days, timezoneOffset: -new Date().getTimezoneOffset() } });
  return response.data;
};
