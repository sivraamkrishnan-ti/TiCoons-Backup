'use client'

import posthog from 'posthog-js'
import { PostHogProvider as PHProvider } from 'posthog-js/react'
import { useEffect } from 'react'
import PostHogPageView from '../components/PostHogPageview'
import { useAuth } from './auth-context'

export { posthog };

export function PostHogProvider({ children }: { children: React.ReactNode }) {
    const { user, loading } = useAuth();

    useEffect(() => {
      posthog.init('phc_EmAOlNQEP05uUYO6k5vKGmZnQo15DmfZ5yLsBMd7qTQ', {
        capture_pageview: false, // Disable automatic pageview capture, as we capture manually
      })
    }, [])

    useEffect(() => {
      // Skip if still loading or not in browser
      if (typeof window === 'undefined' || loading) {
        return;
      }

      // Identify user when logged in
      if (user) {
        posthog.identify(user.id, {
          email: user.email,
          name: user.user_metadata?.full_name || user.email
        });
      } else {
        // Only reset if we're not loading and there's no user (actual logout)
        posthog.reset();
      }
    }, [user, loading])

    return (
      <PHProvider client={posthog}>
        <PostHogPageView />
        {children}
      </PHProvider>
    )
}
