import { Navigate, Route, Routes } from 'react-router-dom';
import RequireAuth from './components/requireauth/RequireAuth';
import { Toast } from './components/toast/Toast'
import { useToastStore } from './stores/toast';
import AppLayout from './components/applayout/AppLayout';
import TopLevelPageLayout from './components/applayout/TopLevelPageLayout';
import RedirectIfSignedIn from './components/requireauth/RedirectIfSignedIn';
import WorkspacePageLayout from './components/workspacepagelayout/WorkspacePageLayout';
import WorkspaceNavLayout from './components/workspacepagelayout/WorkspaceNavLayout';
import { lazy, Suspense, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import useScrollToTop from '@/hooks/use-scrolltotop';
import useResumeRepaint from '@/hooks/use-resume-repaint';
import { useAuth } from '@/hooks/use-auth';
import { LoaderCircle } from 'lucide-react';

// Each page is its own chunk. The layouts hold the Suspense boundary for the
// pages inside them, so the sidebar stays put while a page loads.
const SignIn = lazy(() => import('./pages/auth/SignInPage'));
const SignUp = lazy(() => import('./pages/auth/SignUpPage'));
const ResetPassword = lazy(() => import('./pages/auth/ResetPasswordPage'));
const OAuthAuthorize = lazy(() => import('./pages/auth/OAuthAuthorizePage'));
const HomePage = lazy(() => import('./pages/home/HomePage'));
const ExplorePage = lazy(() => import('./pages/explore/ExplorePage'));
const ExploreNotePage = lazy(() => import('./pages/explore/ExploreNotePage'));
const NotFound = lazy(() => import('./pages/errors/NotFoundPage'));
const Setup = lazy(() => import('./pages/workspacesetup/WorkspaceSetupPage'));
const NoteDetailPage = lazy(() => import('./pages/workspace/notes/NoteDetailPage'));
const FilesPage = lazy(() => import('./pages/workspace/files/FilesPage'));
const SearchPage = lazy(() => import('./pages/workspace/notes/SearchPage'));
const Settings = lazy(() => import('./pages/workspace/settings/SettingsPage'));
const WorkflowsPage = lazy(() => import('./pages/workspace/workflows/WorkflowsPage'));
const WorkflowEditPage = lazy(() => import('./pages/workspace/workflows/WorkflowEditPage'));
const WorkflowSettingsPage = lazy(() => import('./pages/workspace/workflows/WorkflowSettingsPage'));
const MarketplacePage = lazy(() => import('./pages/workspace/workflows/MarketplacePage'));
const RunsPage = lazy(() => import('./pages/workspace/workflows/RunsPage'));
const RunDetailPage = lazy(() => import('./pages/workspace/workflows/RunDetailPage'));
const MessagingPage = lazy(() => import('./pages/workspace/messaging/MessagingPage'));
const CalendarPage = lazy(() => import('./pages/workspace/calendar/CalendarPage'));
const CalendarSlotDetailPage = lazy(() => import('./pages/workspace/calendar/CalendarSlotDetailPage'));
const MapPage = lazy(() => import('./pages/workspace/map/MapPage'));
const MapMarkerDetailPage = lazy(() => import('./pages/workspace/map/MapMarkerDetailPage'));
const KanbanPage = lazy(() => import('./pages/workspace/kanban/KanbanPage'));
const WhiteboardPage = lazy(() => import('./pages/workspace/whiteboard/WhiteboardPage'));
const SpreadsheetPage = lazy(() => import('./pages/workspace/spreadsheet/SpreadsheetPage'));
const TierListPage = lazy(() => import('./pages/workspace/tierlist/TierListPage'));
const ViewsPage = lazy(() => import('./pages/workspace/views/ViewsPage'));
const TrashPage = lazy(() => import('./pages/workspace/trash/TrashPage'));
const AccountSettingsPage = lazy(() => import('./pages/account/AccountSettingsPage'));

const FullPageLoader = () => (
  <div className='w-screen h-dvh flex justify-center items-center'>
    <LoaderCircle className='animate-spin' />
  </div>
);

function App() {
  const toasts = useToastStore((s) => s.toasts);
  const { i18n } = useTranslation();

  const { isLoading } = useAuth();

  useScrollToTop();
  useResumeRepaint();

  useEffect(() => {
    const rtlLanguages = ['ar'];
    const currentLang = i18n.language;
    const direction = rtlLanguages.includes(currentLang) ? 'rtl' : 'ltr';

    document.documentElement.setAttribute('dir', direction);
    document.documentElement.setAttribute('lang', currentLang);
  }, [i18n.language]);

  if (isLoading) {
    return <FullPageLoader />;
  }

  return (
    <>
      <Suspense fallback={<FullPageLoader />}>
      {/* No `location` prop: with one, useNavigationType() inside always says POP. */}
      <Routes>
        <Route element={<RedirectIfSignedIn />}>
          <Route path='signin' element={<SignIn />}></Route>
          <Route path='signup' element={<SignUp />}></Route>
        </Route>
        <Route path='reset-password' element={<ResetPassword />} />
        <Route path='oauth/authorize' element={<OAuthAuthorize />} />
        <Route path='/' element={<RequireAuth />}>
          <Route index element={<Navigate to="/home" replace />} />
          <Route path='/workspace-setup' element={<Setup />} />
          <Route path='workspaces' element={<Navigate to="/home" replace />} />
        </Route>
        <Route element={<AppLayout />}>
          <Route element={<TopLevelPageLayout />}>
            <Route path='explore' element={<ExplorePage />}>
              <Route path='notes/:noteId' element={<ExploreNotePage />} />
            </Route>
            <Route element={<RequireAuth />}>
              <Route path='home' element={<HomePage />} />
              <Route path='account' element={<Navigate to="/account/account" replace />} />
              <Route path='account/:section' element={<AccountSettingsPage />} />
            </Route>
          </Route>
          <Route path='workspaces/:workspaceId' element={<RequireAuth />}>
            <Route element={<WorkspacePageLayout />}>
              <Route path='notes/:noteId' element={<NoteDetailPage />} />
              <Route index element={<SearchPage />} />
              <Route path='notes' element={<Navigate to=".." replace />} />
              <Route path='notes/search' element={<Navigate to=".." replace />} />
              <Route element={<WorkspaceNavLayout />}>
                <Route path='files' element={<FilesPage />} />
                <Route path='views' element={<ViewsPage />} />
                <Route path='trash' element={<TrashPage />} />
                <Route path='settings' element={<Settings />} />
                <Route path='workflows' element={<WorkflowsPage />} />
                <Route path='workflows/settings' element={<WorkflowSettingsPage />} />
                <Route path='workflows/marketplace' element={<MarketplacePage />} />
                <Route path='messaging' element={<MessagingPage />} />
                <Route path='messaging/:channelId' element={<MessagingPage />} />
              </Route>
              <Route path='calendar' element={<Navigate to="..?view=calendar" replace />} />
              <Route path='map' element={<Navigate to="..?view=map" replace />} />
              <Route path='workflows/new' element={<WorkflowEditPage />} />
              <Route path='workflows/:workflowId' element={<WorkflowEditPage />} />
              <Route path='workflows/:workflowId/runs' element={<RunsPage />} />
              <Route path='workflows/:workflowId/runs/:runId' element={<RunDetailPage />} />
              <Route path='calendar/:calendarId' element={<CalendarPage />}>
                <Route path='slot/:slotId' element={<CalendarSlotDetailPage />} />
              </Route>
              <Route path='map/:mapId' element={<MapPage />}>
                <Route path='marker/:markerId' element={<MapMarkerDetailPage />} />
              </Route>
              <Route path='kanban/:kanbanId' element={<KanbanPage />} />
              <Route path='whiteboard/:whiteboardId' element={<WhiteboardPage />} />
              <Route path='spreadsheet/:spreadsheetId' element={<SpreadsheetPage />} />
              <Route path='tierlist/:tierListId' element={<TierListPage />} />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
      {
        toasts.map((t) => (
          <Toast key={t.id} toast={t} />
        ))
      }
    </>
  )
}

export default App
