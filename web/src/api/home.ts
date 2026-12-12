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
  pinned: SearchNote[];
}

export const getHome = async (): Promise<HomeData> => {
  const response = await axios.get('/api/v1/home', { withCredentials: true });
  return response.data;
};

export interface HomeStats {
  /** Notes created per local date (YYYY-MM-DD), oldest first; empty days left out. */
  activity: { date: string; count: number }[];
  /** Blocks per stored node type, in the notes the user may see. */
  blocks: { type: string; blocks: number; notes: number }[];
  tasks: { open: number; done: number };
  /** The most used tags in the notes the user may see, most used first. */
  tags: TagCount[];
}

export const getHomeStats = async (days: number): Promise<HomeStats> => {
  const params = new URLSearchParams({ days: String(days), timezoneOffset: String(-new Date().getTimezoneOffset()) });
  const response = await axios.get(`/api/v1/home/stats?${params}`, { withCredentials: true });
  return response.data;
};
