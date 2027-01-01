import type { ReactNode } from "react";
import { accentStyle } from "./accent";
import { Brand, Crumbs, MobileNav, Pending, Status, type FrameProps } from "./chrome";
import { Workspace } from "./workspace";

export function Frame({
  frame,
  children,
  home,
}: {
  frame: FrameProps;
  children: ReactNode;
  home: ReactNode;
}) {
  return (
    <div
      className="shell estudio"
      data-identity={frame.identity}
      data-theme={frame.resolvedTheme}
      style={accentStyle(frame.accent ?? frame.defaultAccent)}
    >
      <a className="skip-link" href="#marco-content">
        Ir al contenido
      </a>
      <aside className="shell-sidebar estudio-sidebar">{children}</aside>
      <div className="shell-workspace">
        <header className="topbar">
          <MobileNav frame={frame} />
          <div className="mobile-brand">
            <Brand frame={frame} />
          </div>
          <Crumbs frame={frame} />
          <div className="topbar-tools">
            <Pending />
            <Status frame={frame} />
          </div>
        </header>
        <Workspace frame={frame} home={home} />
      </div>
    </div>
  );
}
