import { Navigate, Outlet, useSearchParams } from 'react-router-dom';
import { useCurrentUserStore } from '@/stores/current-user';

/** Sends a signed-in user to the home page instead of sign-in or sign-up. */
const RedirectIfSignedIn = () => {
  const { user } = useCurrentUserStore();
  const [searchParams] = useSearchParams();

  if (user) {
    // Only the OAuth consent page sends people to sign in and expects them back.
    const next = searchParams.get('next');
    return <Navigate to={next?.startsWith('/oauth/authorize?') ? next : '/home'} replace />;
  }

  return <Outlet />;
}

export default RedirectIfSignedIn;
