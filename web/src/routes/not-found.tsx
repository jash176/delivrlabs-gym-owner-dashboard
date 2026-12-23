import { ArrowLeft, Compass } from 'lucide-react';
import { isRouteErrorResponse, useRouteError } from 'react-router';

import { ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';

export function NotFound() {
  return (
    <Card>
      <EmptyState
        icon={Compass}
        title="Page not found"
        description="That address doesn’t match anything in your admin."
        action={
          <ButtonLink to="/" icon={ArrowLeft}>
            Back to dashboard
          </ButtonLink>
        }
      />
    </Card>
  );
}

export function RouteError() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />;
  return (
    <Card style={{ margin: 24 }}>
      <ErrorState title="This page crashed" error={error instanceof Error ? error : undefined} onRetry={() => window.location.reload()} />
    </Card>
  );
}
