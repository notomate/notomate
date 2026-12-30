import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'
import 'leaflet/dist/leaflet.css';
import { i18nReady } from './i18n'
import './lib/axios'
import { Tooltip } from "radix-ui";
import App from './App.tsx'
import ErrorBoundary from './components/errorboundary/ErrorBoundary'
import { UploadPanel } from './components/upload/UploadPanel'
import { Toaster } from './components/toast/Toaster'
import { SidebarProvider } from './components/sidebar/SidebarProvider.tsx';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from './providers/Theme.tsx';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 0,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
})

const render = () => ReactDOM.createRoot(document.getElementById('root')!).render(
  <>
    <Tooltip.Provider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <React.StrictMode>
            <BrowserRouter>
              <SidebarProvider>
                <ErrorBoundary>
                  <App />
                </ErrorBoundary>
              </SidebarProvider>
            </BrowserRouter>
          </React.StrictMode>
        </ThemeProvider>
      </QueryClientProvider>
    </Tooltip.Provider>
    {/* Below md the upload panel and toasts share one full-width stack pinned
        to the top so they never overlap each other; from md up the wrapper
        dissolves and each keeps its own floating corner. */}
    <div className="fixed inset-x-0 top-0 z-toast flex flex-col pointer-events-none md:contents">
      <UploadPanel />
      <Toaster />
    </div>
  </>,
)

i18nReady.then(render, render)
