import type { FrameProps } from "./chrome";
import { Estudio, TurnHeading, TurnStats } from "./Estudio";
import { AccountList, Alerts } from "./turn-ui";

export function IdentityPreview(frame: FrameProps) {
  return (
    <Estudio frame={frame}>
      <div className="studio-home">
        <TurnHeading frame={frame} />
        <TurnStats />
        <div className="studio-flow">
          <AccountList showFilters />
          <Alerts frame={frame} />
        </div>
      </div>
    </Estudio>
  );
}
