import { Link } from '@tanstack/react-router';

import { Button } from '#/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card';
import { m } from '#/paraglide/messages.js';

export function HomePage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">{m.home_welcome_title()}</CardTitle>
        <CardDescription>{m.home_welcome_description()}</CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild size="lg">
          <Link to="/playground">{m.home_cta_playground()}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
