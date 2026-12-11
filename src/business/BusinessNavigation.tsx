import { useState, type MouseEventHandler } from "react";
import {
  Banknote,
  BookOpenText,
  Boxes,
  BriefcaseBusiness,
  Coffee,
  House,
  Settings,
  ShoppingBag,
  Utensils,
} from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { availableBusinessLinks, type BusinessNavigationKey } from "./business-navigation-links";

export type BusinessDestination = BusinessNavigationKey | "inicio";
export type BusinessLink = ReturnType<typeof availableBusinessLinks>[number];

const icons = {
  pedidos: ShoppingBag,
  mesas: Utensils,
  inventario: Boxes,
  gastos: Banknote,
  notas: BookOpenText,
  configuracion: Settings,
};

const areas = [
  { key: "operacion", label: "Operación", icon: Coffee, modules: ["pedidos", "mesas"] },
  {
    key: "administracion",
    label: "Administración",
    icon: BriefcaseBusiness,
    modules: ["inventario", "gastos", "notas", "configuracion"],
  },
];

type Props = {
  links: BusinessLink[];
  active: BusinessDestination;
  onNavigate?: MouseEventHandler<HTMLAnchorElement>;
};

export function BusinessNavigation({ links, active, onNavigate }: Props) {
  const [selection, setSelection] = useState<{ active: BusinessDestination; open: string[] }>();
  const groups = areas
    .map((area) => ({ ...area, links: links.filter((link) => area.modules.includes(link.key)) }))
    .filter((area) => area.links.length > 0);
  const current = groups.find((area) => area.links.some((link) => link.key === active));
  const open =
    selection?.active === active
      ? selection.open
      : groups.slice(0, 1).map((group) => current?.key ?? group.key);

  return (
    <nav className="business-navigation" aria-label="Módulos disponibles">
      <a
        className="business-destination"
        href="/"
        aria-current={active === "inicio" ? "page" : undefined}
        onClick={onNavigate}
      >
        <House aria-hidden="true" /> Inicio
      </a>
      {groups.length > 0 && (
        <>
          <p className="business-navigation-caption">Áreas del negocio</p>
          <Accordion multiple value={open} onValueChange={(open) => setSelection({ active, open })}>
            {groups.map((area) => (
              <AccordionItem key={area.key} value={area.key} data-current={area === current}>
                <AccordionTrigger>
                  <span className="business-area-icon">
                    <area.icon aria-hidden="true" />
                  </span>
                  {area.label}
                </AccordionTrigger>
                <AccordionContent>
                  <ul>
                    {area.links.map((link) => {
                      const Icon = icons[link.key];
                      return (
                        <li key={link.key}>
                          <a
                            className="business-destination"
                            href={link.href}
                            aria-current={active === link.key ? "page" : undefined}
                            onClick={onNavigate}
                          >
                            <Icon aria-hidden="true" /> {link.label}
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </>
      )}
    </nav>
  );
}
