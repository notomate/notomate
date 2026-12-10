import axios from 'axios';
import type { ChannelData } from '@/api/channel';
import type { SearchNote } from '@/api/search';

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
  channels: ChannelData[];
}

export const getHome = async (): Promise<HomeData> => {
  const response = await axios.get('/api/v1/home', { withCredentials: true });
  return response.data;
};
