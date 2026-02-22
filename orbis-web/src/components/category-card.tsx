import { Card, CardContent } from "@/components/ui/card";
import { SmartLink } from "@/components/smart-link";

export function CategoryCard({
  title,
  description,
  href,
}: {
  title: string;
  description: string;
  href: string;
}) {
  return (
    <SmartLink href={href} className="block">
      <Card className="hover:border-white/20 hover:bg-white/[0.06]">
        <CardContent>
          <div className="text-base font-semibold">{title}</div>
          <div className="mt-1 text-sm text-white/60">{description}</div>
        </CardContent>
      </Card>
    </SmartLink>
  );
}
