import axios from 'axios';

/** Whether the URL is a short link copied from the Threads or TikTok app, which only redirects to the post. */
export const isShareLink = (site: 'threads' | 'tiktok', url: string): boolean => {
  try {
    const { protocol, hostname, pathname } = new URL(url);
    if (!/^https?:$/.test(protocol)) return false;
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
