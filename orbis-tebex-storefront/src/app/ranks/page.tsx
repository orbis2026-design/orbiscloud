import { RankGrid } from "@/components/rank-grid";

export default function RanksPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Ranks</h1>
      <p className="text-sm text-white/70 max-w-2xl">
        These are the tier gradients and presentation. Once your Tebex packages are named (e.g. <code className="text-white">Rank: Cirrus</code>),
        we auto-map and attach checkout.
      </p>
      <RankGrid />
    </div>
  );
}
