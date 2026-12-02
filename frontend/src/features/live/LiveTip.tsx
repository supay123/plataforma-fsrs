import { Eyebrow } from "../../components/ui";
import { LIVE_TIPS } from "./live-tips";
import { useRotatingTip } from "./use-rotating-tip";

const TIP_INTERVAL_MS = 6000;

/** Consejo que rota mientras el estudiante espera: insiste en responder rápido y bien. */
export function LiveTip() {
  const tip = useRotatingTip(LIVE_TIPS, TIP_INTERVAL_MS);
  return <div key={tip} className="max-w-md animate-tip rounded-2xl border-2 border-line bg-blocks px-4 py-3 text-left text-sm text-on-blocks">
    <Eyebrow className="mb-1">Consejo</Eyebrow>
    {tip}
  </div>;
}
