import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthKitProvider, useAuth } from '@workos-inc/authkit-react';
import { ConvexReactClient } from 'convex/react';
import { ConvexProviderWithAuthKit } from './ConvexProviderWithAuthKit';
import './index.css';
import App, { Setup } from './App.tsx';
import { ErrorBoundary } from './ErrorBoundary.tsx';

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
