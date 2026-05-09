import { Link } from '@tanstack/react-router';

import { Button } from '#/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card';

export function HomePage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">Welcome to TWAI Webconsole</CardTitle>
        <CardDescription>
          This is the home page. Use the navigation above to explore the
          webconsole, or jump straight into the SSR demo.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild size="lg">
          <Link to="/playground">Try the SSR playground</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
