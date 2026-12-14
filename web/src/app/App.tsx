import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { AuthProvider } from '../features/auth/AuthProvider';
import { router } from './router';
import { UiProvider } from '../lib/ui';

export function App() {
  // Fallback: whenever Supabase reports a password-recovery sign-in, send the user to set a new password.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') void router.navigate('/reset-password', { replace: true });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <AuthProvider>
      <UiProvider>
        <RouterProvider router={router} />
      </UiProvider>
    </AuthProvider>
  );
}
