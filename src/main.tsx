import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthKitProvider, useAuth } from '@workos-inc/authkit-react';
import { ConvexReactClient } from 'convex/react';
import { ConvexProviderWithAuthKit } from './ConvexProviderWithAuthKit';
import './index.css';
import App, { Setup } from './App.tsx';
import { ErrorBoundary } from './ErrorBoundary.tsx';

// Preserve a one-time workspace invite locally across the hosted sign-in redirect.
const invite = new URLSearchParams(location.search).get('invite');
if (invite) {
  sessionStorage.setItem('operiq.pendingInvite', invite);
  const clean = new URL(location.href);
  clean.searchParams.delete('invite');
  history.replaceState(null, '', clean);
}

const configured =
  /^https?:\/\//.test(import.meta.env.VITE_CONVEX_URL || '') &&
  /^client_/.test(import.meta.env.VITE_WORKOS_CLIENT_ID || '');
const convex = configured ? new ConvexReactClient(import.meta.env.VITE_CONVEX_URL) : null;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {convex ? (
        <AuthKitProvider
          clientId={import.meta.env.VITE_WORKOS_CLIENT_ID}
          redirectUri={import.meta.env.VITE_WORKOS_REDIRECT_URI}
        >
          <ConvexProviderWithAuthKit client={convex} useAuth={useAuth}>
            <App />
          </ConvexProviderWithAuthKit>
        </AuthKitProvider>
      ) : (
        <Setup />
      )}
    </ErrorBoundary>
  </StrictMode>,
);
