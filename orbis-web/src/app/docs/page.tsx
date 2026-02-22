import { Card, CardContent } from "@/components/ui/card";

export default function DocsPage() {
  return (
    <Card>
      <CardContent className="space-y-2">
        <div className="text-2xl font-semibold">Docs</div>
        <p className="text-sm text-white/60">
          Placeholder route. In Milestone 2+, this can be powered by CMS Pages (Studio) or Markdown.
        </p>
      </CardContent>
    </Card>
  );
}
