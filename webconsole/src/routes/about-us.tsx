import { createFileRoute } from '@tanstack/react-router';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card';
import { m } from '#/paraglide/messages.js';

export const Route = createFileRoute('/about-us')({
  component: AboutUsPage,
});

function AboutUsPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">{m.about_us_title()}</CardTitle>
        <CardDescription>{m.about_us_description()}</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">{m.about_us_stack_note()}</p>
      </CardContent>
    </Card>
  );
}
