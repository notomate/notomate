import axios from 'axios';
import type { SearchNote, TagCount } from '@/api/search';

export interface HomeWorkspace {
  id: string;
  name: string;
}

/** The home page's data, gathered from every workspace the user belongs to. */
export interface HomeData {
  workspaces: HomeWorkspace[];
  /** Most recently edited first. */
  recent: SearchNote[];
}

/** `workspaceId` narrows the notes to one workspace; every workspace otherwise. */
export const getHome = async (workspaceId?: string): Promise<HomeData> => {
  const response = await axios.get('/api/v1/home', { params: { workspaceId: workspaceId || undefined }, withCredentials: true });
  return response.data;
};

export interface HomeStats {
  /** Notes created per local date (YYYY-MM-DD), oldest first; empty days left out. */
  activity: { date: string; count: number }[];
  /** Blocks per stored node type, in the notes the user may see. */
  blocks: { type: string; blocks: number; notes: number }[];
  tasks: { open: number; done: number };
  /** How many notes there are, archived ones aside. */
  notes: number;
  /** The most used tags in the notes the user may see, most used first. */
  tags: TagCount[];
}

/** Of one workspace's notes with `workspaceId`. */
export const getHomeStats = async (days: number, workspaceId?: string): Promise<HomeStats> => {
  const params = new URLSearchParams({ days: String(days), timezoneOffset: String(-new Date().getTimezoneOffset()) });
  if (workspaceId) params.set('workspaceId', workspaceId);
  const response = await axios.get(`/api/v1/home/stats?${params}`, { withCredentials: true });
  return response.data;
};

/** An entry of the home page's left column: a set of its filters, as URL parameters. */
export interface HomeView {
  id: string;
  name: string;
  filters: string;
}

export const getHomeViews = async (): Promise<HomeView[]> => {
  const response = await axios.get('/api/v1/home/views', { withCredentials: true });
  return response.data;
};

/** Replaces the whole list. */
export const updateHomeViews = async (views: HomeView[]): Promise<void> => {
  await axios.put('/api/v1/home/views', { views }, { withCredentials: true });
};
