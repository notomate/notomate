import axios from 'axios';

/** Whether the URL is a short link copied from the Threads, TikTok, Instagram or Facebook app, which only redirects to the post. */
export const isShareLink = (site: 'threads' | 'tiktok' | 'instagram' | 'facebook', url: string): boolean => {
  try {
    const { protocol, hostname, pathname } = new URL(url);
    if (!/^https?:$/.test(protocol)) return false;
    if (site === 'instagram') return /^(www\.)?instagram\.com$/.test(hostname) && /^\/share\/./.test(pathname);
    if (site === 'facebook') {
      return hostname === 'fb.watch' ? pathname.length > 1 : /^((www|m|web)\.)?facebook\.com$/.test(hostname) && /^\/share\/./.test(pathname);
    }
    return site === 'threads'
      ? /^(www\.)?threads\.(com|net)$/.test(hostname) && /^\/(share|t)\/./.test(pathname)
      : /^v[tm]\.tiktok\.com$/.test(hostname)
        ? pathname.length > 1
        : /^((www|m)\.)?tiktok\.com$/.test(hostname) && /^\/t\/./.test(pathname);
  } catch {
    return false;
  }
};

/** The post URL behind a share link. The sites allow no CORS, so the API follows the redirect. */
export const resolveShareLink = async (url: string): Promise<string> => {
  const response = await axios.get('/api/v1/share-links/resolve', { params: { url }, withCredentials: true });
  return response.data.url;
};
