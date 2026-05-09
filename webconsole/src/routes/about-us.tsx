import { createFileRoute } from '@tanstack/react-router';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card';

export const Route = createFileRoute('/about-us')({
  component: AboutUsPage,
});

function AboutUsPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">About Us</CardTitle>
        <CardDescription>
          TWAI Webconsole is the management surface for Sentinel Tech&apos;s
          hospitality products.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">
          Built with TanStack Start, React 19, Tailwind CSS, and shadcn/ui.
        </p>
      </CardContent>
    </Card>
  );
}
